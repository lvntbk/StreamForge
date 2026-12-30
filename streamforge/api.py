"""HTTP upload, job status and playback endpoint. Local demonstration only."""
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, File, HTTPException, UploadFile, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from . import store
from .encoder import generate_demo

WEB = Path(__file__).resolve().parents[1]/'web'
MAX_BYTES = 100*1024*1024

@asynccontextmanager
async def lifespan(app):
    store.init()
    yield

app = FastAPI(title='StreamForge',version='0.2.0',lifespan=lifespan)
# This service is deliberately local-only. Reject unexpected Host headers and
# cross-origin browser writes, including multipart requests to the loopback API.
app.add_middleware(TrustedHostMiddleware, allowed_hosts=['localhost', '127.0.0.1'])

@app.middleware('http')
async def restrict_browser_writes(request: Request, call_next):
    if request.method not in {'GET', 'HEAD', 'OPTIONS'}:
        origin = request.headers.get('origin')
        expected = f'{request.url.scheme}://{request.url.netloc}'
        if (origin is not None and origin != expected) or request.headers.get('sec-fetch-site') == 'cross-site':
            return JSONResponse(status_code=403, content={'detail': 'Cross-origin write rejected'})
    return await call_next(request)

app.mount('/assets',StaticFiles(directory=WEB),name='assets')

@app.get('/')
def index():
    return FileResponse(WEB/'index.html')

@app.get('/api/health')
def health():
    try:
        status = store.system_status()
        return {'status':'ok', 'database':status['database']}
    except Exception:
        return JSONResponse(status_code=503,content={'status':'unavailable'})

@app.get('/api/system')
def system():
    return store.system_status()

def public_job(row):
    ready = row['status'] == 'ready'
    return {**row, 'playback_url': f"/media/{row['id']}/master.m3u8" if ready else None}

@app.get('/api/jobs/{job_id}/media-info')
def media_info(job_id: str):
    row = store.get(job_id)
    if not row or row['status'] != 'ready':
        raise HTTPException(404, 'Media unavailable')
    root = store.OUTPUTS / job_id
    variants = []
    for height in (360,720):
        paths = list((root / str(height)).glob('segment_*.ts'))
        variants.append({'height':height,'segments':len(paths),'bytes':sum(path.stat().st_size for path in paths)})
    return {'duration':row['duration'], 'encode_seconds':row['encode_seconds'], 'variants':variants}

@app.get('/api/jobs')
def list_jobs():
    return [public_job(row) for row in store.jobs()]

@app.get('/api/jobs/{job_id}')
def get_job(job_id: str):
    row = store.get(job_id)
    if not row: raise HTTPException(404,'Job not found')
    return public_job(row)

@app.post('/api/jobs',status_code=202)
async def upload(file: UploadFile=File(...)):
    job_id = uuid.uuid4().hex
    target = store.INPUTS/(job_id+'.mp4')
    size = 0
    try:
        with target.open('xb') as f:
            while chunk := await file.read(1024*1024):
                size += len(chunk)
                if size > MAX_BYTES: raise HTTPException(413,'Maximum file size is 100 MB.')
                f.write(chunk)
        if size == 0: raise HTTPException(400,'Empty file.')
        store.add(job_id, (file.filename or 'Untitled video')[:150])
    except Exception:
        target.unlink(missing_ok=True)
        raise
    finally:
        await file.close()
    return public_job(store.get(job_id))

@app.post('/api/demo',status_code=202)
def demo():
    job_id = uuid.uuid4().hex
    target = store.INPUTS/(job_id+'.mp4')
    try:
        generate_demo(target)
        store.add(job_id,'StreamForge · synthetic test pattern')
    except Exception:
        target.unlink(missing_ok=True)
        raise
    return public_job(store.get(job_id))

@app.post('/api/jobs/{job_id}/retry',status_code=202)
def retry(job_id: str):
    if not store.get(job_id): raise HTTPException(404,'Job not found')
    if not store.retry(job_id): raise HTTPException(409,'Only failed jobs can be retried.')
    return public_job(store.get(job_id))

@app.get('/media/{job_id}/{path:path}')
def media(job_id: str, path: str):
    row = store.get(job_id)
    if not row or row['status'] != 'ready': raise HTTPException(404,'Media unavailable')
    root = (store.OUTPUTS/job_id).resolve()
    target = (root/path).resolve()
    if not target.is_relative_to(root) or not target.is_file() or target.suffix not in ('.m3u8','.ts'):
        raise HTTPException(404,'Media unavailable')
    mime = 'application/vnd.apple.mpegurl' if target.suffix=='.m3u8' else 'video/mp2t'
    return FileResponse(target,media_type=mime)
