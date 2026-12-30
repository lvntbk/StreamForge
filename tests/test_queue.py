import os
import tempfile
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch
if os.environ.get('STREAMFORGE_DATABASE_URL') and os.environ.get('STREAMFORGE_TEST_DB') != '1':
    raise RuntimeError('Use only a dedicated empty test database and set STREAMFORGE_TEST_DB=1.')
from streamforge import store


class QueueTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        override = patch.multiple(store, DATA=root, INPUTS=root/'inputs', OUTPUTS=root/'hls', DB=root/'jobs.db')
        override.start()
        self.addCleanup(override.stop)
        store.init()
        # Only test-owned databases are used; never clear an arbitrary DSN.
        self.ids = []
        self.addCleanup(self.clean_rows)

    def clean_rows(self):
        with store.connect() as db:
            for job in self.ids:
                db.execute('DELETE FROM jobs WHERE id=?', (job,))

    def add_job(self):
        job = uuid.uuid4().hex
        self.ids.append(job)
        store.add(job,'queue test')
        return job

    def test_concurrent_claim(self):
        job = self.add_job()
        with ThreadPoolExecutor(max_workers=8) as pool:
            claims = list(pool.map(lambda _: store.claim(), range(8)))
        self.assertEqual(claims.count(job),1)
        self.assertEqual(claims.count(None),7)
        row=store.get(job)
        self.assertEqual(row['attempts'],1)
        self.assertIsNotNone(row['started_at'])
        store.finish(job, duration=12, encode_seconds=2.5)
        self.assertEqual(store.get(job)['encode_seconds'],2.5)
        self.assertFalse(store.retry(job))

    def test_recovery_and_retry(self):
        job=self.add_job()
        self.assertEqual(store.claim(),job)
        store.recover_interrupted()
        self.assertEqual(store.get(job)['status'],'failed')
        self.assertTrue(store.retry(job))
        self.assertFalse(store.retry(job))
        self.assertEqual(store.claim(),job)
        self.assertEqual(store.get(job)['attempts'],2)
        store.finish(job,error='test error',encode_seconds=0.2)
        self.assertEqual(store.get(job)['status'],'failed')

    def test_worker_heartbeat_and_guard(self):
        with store.worker_guard() as check:
            check()
            if store.DSN:
                with self.assertRaisesRegex(RuntimeError,'Another StreamForge worker'):
                    with store.worker_guard():
                        pass
            store.heartbeat()
            status=store.system_status()
            self.assertTrue(status['worker_online'])
            self.assertEqual(status['database'],store.BACKEND)

    def test_idempotent_init(self):
        job=self.add_job()
        store.init()
        self.assertEqual(store.get(job)['status'],'queued')

    @unittest.skipIf(bool(os.environ.get('STREAMFORGE_DATABASE_URL')), 'SQLite legacy schema test')
    def test_sqlite_legacy_migration(self):
        import sqlite3
        legacy = Path(self.temp.name)/'legacy.db'
        with sqlite3.connect(legacy) as db:
            db.execute('CREATE TABLE jobs(id TEXT PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,error TEXT,duration REAL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)')
            db.execute("INSERT INTO jobs VALUES ('legacy','old video','ready',1,NULL,12,'2026-12-28','2026-12-28')")
        with patch.object(store,'DB',legacy):
            store.init()
            row=store.get('legacy')
            self.assertEqual(row['title'],'old video')
            self.assertEqual(row['status'],'ready')
            self.assertIsNone(row['encode_seconds'])
