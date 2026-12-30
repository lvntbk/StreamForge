"""Persistent job queue: PostgreSQL for Compose, SQLite for portable demos."""
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

DATA = Path(os.environ.get('STREAMFORGE_DATA', './data')).resolve()
INPUTS = DATA / 'inputs'
OUTPUTS = DATA / 'hls'
DB = DATA / 'jobs.db'
DSN = os.environ.get('STREAMFORGE_DATABASE_URL', '')
BACKEND = 'postgresql' if DSN else 'sqlite'
# Dedicated application-specific locks; not a distributed lease implementation.
SCHEMA_LOCK = 72461801
WORKER_LOCK = 72461802


def now():
    return datetime.now(timezone.utc).isoformat()


def postgres_connection(**kwargs):
    import psycopg
    from psycopg.rows import dict_row
    return psycopg.connect(DSN, row_factory=dict_row, connect_timeout=5, **kwargs)


class Connection:
    def __init__(self, db):
        self.db = db

    def execute(self, sql, args=()):
        return self.db.execute(sql.replace('?', '%s') if DSN else sql, args)


@contextmanager
def connect():
    db = postgres_connection() if DSN else sqlite3.connect(DB, timeout=15)
    if not DSN:
        db.row_factory = sqlite3.Row
    try:
        with db:
            yield Connection(db)
    finally:
        db.close()


def init():
    for d in (INPUTS, OUTPUTS):
        d.mkdir(parents=True, exist_ok=True)
    with connect() as db:
        if DSN:
            db.execute('SELECT pg_advisory_xact_lock(?)', (SCHEMA_LOCK,))
        else:
            db.execute('PRAGMA journal_mode=WAL')
            db.execute('BEGIN IMMEDIATE')
        db.execute("""CREATE TABLE IF NOT EXISTS jobs(
          id TEXT PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0, error TEXT, duration DOUBLE PRECISION,
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL)""")
        if DSN:
            columns = {r['column_name'] for r in db.execute("SELECT column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='jobs'")}
        else:
            columns = {r['name'] for r in db.execute('PRAGMA table_info(jobs)')}
        # Additive migration preserves v0.1 rows and files.
        for name, kind in [('started_at','TEXT'), ('finished_at','TEXT'), ('encode_seconds','DOUBLE PRECISION')]:
            if name not in columns:
                db.execute(f'ALTER TABLE jobs ADD COLUMN {name} {kind}')
        db.execute('CREATE INDEX IF NOT EXISTS jobs_status_created ON jobs(status,created_at)')
        db.execute("CREATE TABLE IF NOT EXISTS worker_state (id INTEGER PRIMARY KEY, heartbeat TEXT NOT NULL)")


def add(job_id, title):
    stamp = now()
    with connect() as db:
        db.execute("INSERT INTO jobs(id,title,status,attempts,created_at,updated_at) VALUES (?,?,'queued',0,?,?)", (job_id,title,stamp,stamp))


def jobs():
    with connect() as db:
        return [dict(r) for r in db.execute('SELECT * FROM jobs ORDER BY created_at DESC,id DESC')]


def get(job_id):
    with connect() as db:
        r = db.execute('SELECT * FROM jobs WHERE id=?',(job_id,)).fetchone()
        return dict(r) if r else None


def claim():
    with connect() as db:
        if not DSN:
            db.execute('BEGIN IMMEDIATE')
        query = "SELECT id FROM jobs WHERE status='queued' ORDER BY created_at,id LIMIT 1"
        if DSN:
            query += ' FOR UPDATE SKIP LOCKED'
        r = db.execute(query).fetchone()
        if not r:
            return None
        stamp = now()
        db.execute("UPDATE jobs SET status='processing',attempts=attempts+1,error=NULL,started_at=?,finished_at=NULL,encode_seconds=NULL,updated_at=? WHERE id=?",(stamp,stamp,r['id']))
        return r['id']


def finish(job_id, duration=None, error=None, encode_seconds=None):
    stamp = now()
    with connect() as db:
        db.execute("UPDATE jobs SET status=?, duration=?,error=?,updated_at=?,finished_at=?,encode_seconds=? WHERE id=? AND status='processing'",
            ('failed' if error else 'ready',duration,error,stamp,stamp,encode_seconds,job_id))


def retry(job_id):
    with connect() as db:
        return db.execute("UPDATE jobs SET status='queued',error=NULL,started_at=NULL,finished_at=NULL,encode_seconds=NULL,updated_at=? WHERE id=? AND status='failed'",(now(),job_id)).rowcount == 1


def recover_interrupted():
    # Only under the single worker guard. A completed disk publication can be reused on retry.
    stamp = now()
    with connect() as db:
        db.execute("UPDATE jobs SET status='failed',error='Worker interrupted; retry available.',updated_at=?,finished_at=? WHERE status='processing'",(stamp,stamp))


@contextmanager
def worker_guard():
    if not DSN:
        # Cross-platform SQLite mode retains the original one-worker contract.
        yield lambda: None
        return
    with postgres_connection(autocommit=True) as db:
        if not db.execute('SELECT pg_try_advisory_lock(%s) AS acquired', (WORKER_LOCK,)).fetchone()['acquired']:
            raise RuntimeError('Another StreamForge worker is already running. This demo supports one worker.')
        # Keep the lock session open while the worker is running; fail on lost connection.
        yield lambda: db.execute('SELECT 1').fetchone()


def heartbeat():
    with connect() as db:
        db.execute('INSERT INTO worker_state(id,heartbeat) VALUES (1,?) ON CONFLICT(id) DO UPDATE SET heartbeat=excluded.heartbeat', (now(),))


def system_status():
    with connect() as db:
        counts = {s: 0 for s in ('queued','processing','ready','failed')}
        for row in db.execute('SELECT status, COUNT(*) AS count FROM jobs GROUP BY status'):
            counts[row['status']] = row['count']
        row = db.execute('SELECT heartbeat FROM worker_state WHERE id=1').fetchone()
        heartbeat_at = row['heartbeat'] if row else None
        online = bool(heartbeat_at and (datetime.now(timezone.utc)-datetime.fromisoformat(heartbeat_at)).total_seconds() < 12)
        ready = db.execute("SELECT COALESCE(SUM(duration),0) AS seconds, AVG(encode_seconds) AS average FROM jobs WHERE status='ready'").fetchone()
        return {'database':BACKEND,'worker_online':online,'worker_heartbeat':heartbeat_at,'counts':counts,
                'published_seconds':round(ready['seconds'],1),'average_encode_seconds':round(ready['average'],1) if ready['average'] is not None else None}
