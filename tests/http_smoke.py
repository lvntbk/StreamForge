"""Exercise actual HTTP and a separate worker, not only in-process TestClient.
Set STREAMFORGE_TEST_DB=1 and use a disposable empty database for PostgreSQL.
"""
import json
import os
import subprocess
import sys
import tempfile
import time
from urllib.request import Request, urlopen

BASE='http://127.0.0.1:8765'
if os.environ.get('STREAMFORGE_DATABASE_URL') and os.environ.get('STREAMFORGE_TEST_DB') != '1':
    raise RuntimeError('Use a dedicated empty test database.')


def get(path, method='GET'):
    with urlopen(Request(BASE+path,method=method), timeout=60 if method=='POST' else 5) as response:
        return response.read()


def wait_for(fn, timeout=45):
    end=time.monotonic()+timeout
    while time.monotonic()<end:
        try:
            value=fn()
            if value: return value
        except OSError:
            pass
        time.sleep(.25)
    raise RuntimeError('Timed out waiting for HTTP/worker condition')


def stop(proc):
    if proc.poll() is None:
        proc.terminate()
        proc.wait(timeout=10)

with tempfile.TemporaryDirectory() as data:
    env={**os.environ,'STREAMFORGE_DATA':data}
    api_args=[sys.executable,'-m','uvicorn','streamforge.api:app','--host','127.0.0.1','--port','8765']
    worker_args=[sys.executable,'-m','streamforge.worker']
    processes=[]
    try:
        api=subprocess.Popen(api_args,env=env); processes.append(api)
        worker=subprocess.Popen(worker_args,env=env); processes.append(worker)
        wait_for(lambda: json.loads(get('/api/health'))['status']=='ok')
        wait_for(lambda: json.loads(get('/api/system'))['worker_online'])
        queued=json.loads(get('/api/demo','POST'))
        job=queued['id']
        def ready():
            data=json.loads(get('/api/jobs/'+job))
            if data['status']=='failed': raise AssertionError(data)
            return data if data['status']=='ready' else None
        result=wait_for(ready)
        assert result['attempts']==1 and result['encode_seconds']>0
        assert b'360/index.m3u8' in get(result['playback_url']) and b'720/index.m3u8' in get(result['playback_url'])
        for height in (360,720):
            assert get(f'/media/{job}/{height}/segment_0000.ts')
        info=json.loads(get('/api/jobs/'+job+'/media-info'))
        assert len(info['variants'])==2
        assert all(item['segments']>0 and item['bytes']>0 for item in info['variants'])
        stop(worker);stop(api)
        api=subprocess.Popen(api_args,env=env);processes.append(api)
        worker=subprocess.Popen(worker_args,env=env);processes.append(worker)
        wait_for(lambda: json.loads(get('/api/health'))['status']=='ok')
        after=wait_for(ready)
        assert after['attempts']==1 and get(after['playback_url'])
        print('PASS: HTTP ingest, separate worker, real HLS files, media metrics, restart persistence.')
    finally:
        for proc in reversed(processes): stop(proc)
