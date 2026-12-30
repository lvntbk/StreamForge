"""Optional browser end-to-end smoke: requires playwright and Chromium."""
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

if os.environ.get('STREAMFORGE_DATABASE_URL') and os.environ.get('STREAMFORGE_TEST_DB') != '1':
    raise RuntimeError('Use a dedicated empty test database.')

with tempfile.TemporaryDirectory() as data:
    env={**os.environ,'STREAMFORGE_DATA':data}
    api=subprocess.Popen([sys.executable,'-m','uvicorn','streamforge.api:app','--host','127.0.0.1','--port','8765'],env=env)
    worker=subprocess.Popen([sys.executable,'-m','streamforge.worker'],env=env)
    try:
        for _ in range(60):
            try:
                urlopen('http://127.0.0.1:8765/api/health',timeout=1).close()
                break
            except OSError: time.sleep(.25)
        else: raise RuntimeError('API not ready')
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
            page=browser.new_page(viewport={'width':1440,'height':1050})
            page.goto('http://127.0.0.1:8765/')
            page.get_by_role('button',name='Örnek video üret').click()
            page.get_by_role('button',name='Oynat',exact=True).wait_for(timeout=60000)
            page.get_by_role('button',name='Oynat',exact=True).click()
            page.wait_for_function("document.querySelector('video').currentTime > 0.5",timeout=30000)
            page.locator('#quality').select_option(label='360p')
            page.wait_for_function("document.querySelector('video').videoHeight === 360",timeout=20000)
            page.locator('#quality').select_option(label='720p')
            page.wait_for_function("document.querySelector('video').videoHeight === 720",timeout=20000)
            assert page.locator('#quality option').count()==3
            page.screenshot(path=os.environ.get('SCREENSHOT_PATH','streamforge-preview.png'),full_page=True)
            print('PASS: HTTP playback, actual 360p and 720p decoded frames, quality switch.')
            browser.close()
    finally:
        for proc in (worker,api):
            proc.terminate()
            proc.wait(timeout=10)
