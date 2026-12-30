import tempfile
import unittest
from pathlib import Path
import os

# Separate test data before importing application modules.
sandbox=tempfile.TemporaryDirectory()
os.environ['STREAMFORGE_DATA']=sandbox.name
if os.environ.get('STREAMFORGE_DATABASE_URL') and os.environ.get('STREAMFORGE_TEST_DB') != '1':
    raise RuntimeError('Use only a dedicated empty test database and set STREAMFORGE_TEST_DB=1.')
from streamforge import store
from streamforge.encoder import generate_demo, validate_variant
from streamforge.worker import process_one
from fastapi.testclient import TestClient
from streamforge.api import app

class PipelineTests(unittest.TestCase):
    def test_reject_untrusted_browser_requests(self):
        with TestClient(app, base_url='http://localhost') as client:
            self.assertEqual(client.get('/api/health', headers={'host':'untrusted.example'}).status_code,400)
            self.assertEqual(client.post('/api/demo', headers={'origin':'https://untrusted.example'}).status_code,403)
            self.assertEqual(client.post('/api/demo', headers={'sec-fetch-site':'cross-site'}).status_code,403)
            self.assertEqual(client.get('/api/health').status_code,200)
            response = client.post('/api/jobs', headers={'origin':'http://localhost'}, files={'file':('empty.mp4',b'','video/mp4')})
            self.assertEqual(response.status_code,400)
            self.assertEqual(response.json()['detail'],'Empty file.')

    def test_full_pipeline(self):
        with TestClient(app, base_url='http://localhost') as client:
            r=client.post('/api/demo')
            self.assertEqual(r.status_code,202)
            job=r.json()['id']
            self.assertEqual(client.get(f'/media/{job}/master.m3u8').status_code,404)
            self.assertTrue(process_one())
            data=client.get('/api/jobs/'+job).json()
            self.assertEqual(data['status'],'ready',data)
            self.assertAlmostEqual(data['duration'],12,delta=.1)
            self.assertGreater(data['encode_seconds'],0)
            info=client.get(f'/api/jobs/{job}/media-info').json()
            self.assertEqual([v['height'] for v in info['variants']],[360,720])
            self.assertTrue(all(v['segments'] and v['bytes'] for v in info['variants']))
            self.assertEqual(client.get('/api/health').json()['database'],store.BACKEND)
            self.assertGreaterEqual(client.get('/api/system').json()['counts']['ready'],1)
            master=client.get(data['playback_url'])
            self.assertEqual(master.status_code,200)
            for h in (360,720):
                self.assertIn(f'{h}/index.m3u8',master.text)
                manifest=client.get(f'/media/{job}/{h}/index.m3u8')
                self.assertIn('#EXT-X-ENDLIST',manifest.text)
                self.assertEqual(client.get(f'/media/{job}/{h}/segment_0000.ts').status_code,200)
                validate_variant(store.OUTPUTS/job/str(h))
            self.assertEqual(client.post(f'/api/jobs/{job}/retry').status_code,409)
    def test_uploaded_mp4(self):
        source=Path(sandbox.name)/'sample.mp4'
        generate_demo(source)
        with TestClient(app, base_url='http://localhost') as client:
            with source.open('rb') as video:
                r=client.post('/api/jobs',files={'file':('sample.mp4',video,'video/mp4')})
            self.assertEqual(r.status_code,202)
            job=r.json()['id']
            self.assertTrue(process_one())
            self.assertEqual(client.get('/api/jobs/'+job).json()['status'],'ready')
    def test_invalid_upload_and_retry(self):
        with TestClient(app, base_url='http://localhost') as client:
            r=client.post('/api/jobs',files={'file':('bad.mp4',b'not a video','video/mp4')})
            self.assertEqual(r.status_code,202)
            job=r.json()['id']
            self.assertTrue(process_one())
            data=client.get('/api/jobs/'+job).json()
            self.assertEqual(data['status'],'failed')
            self.assertEqual(data['attempts'],1)
            self.assertFalse((store.OUTPUTS/job).exists())
            self.assertEqual(client.get(f'/media/{job}/master.m3u8').status_code,404)
            self.assertEqual(client.post(f'/api/jobs/{job}/retry').status_code,202)
            self.assertTrue(process_one())
            self.assertEqual(client.get('/api/jobs/'+job).json()['attempts'],2)
            self.assertEqual(client.post('/api/jobs',files={'file':('empty.mp4',b'','video/mp4')}).status_code,400)

if __name__=='__main__': unittest.main()
