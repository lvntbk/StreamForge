"""Run with demo served at localhost:8255 and Chromium installed."""
import json
import os
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from demo_wait import wait_for

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    core = os.getenv("FFMPEG_CORE_DIR")
    page = browser.new_page(
        viewport={"width": 375, "height": 812}, service_workers="block" if core else "allow",
    )
    if core:
        page.context.route("https://cdn.jsdelivr.net/**", lambda route: route.fulfill(
            path=Path(core) / route.request.url.rsplit("/", 1)[-1],
            headers={"Access-Control-Allow-Origin": "*"},
        ))
        page.add_init_script("""() => {
            const supported = MediaRecorder.isTypeSupported.bind(MediaRecorder);
            MediaRecorder.isTypeSupported = type => !type.includes('mp4') && supported(type);
        }""")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(8000)
    page.goto("http://127.0.0.1:8255/")
    if not core:
        wait_for(page, "!!navigator.serviceWorker.controller")
        page.context.set_offline(True)
        page.reload(wait_until="domcontentloaded")
    for selector, color in [("#file", "red"), ("#extra", "blue")]:
        path = Path(tmp) / (color + ".mp4")
        subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i",
                        f"color={color}:s=320x180", "-f", "lavfi", "-i", "sine=frequency=440",
                        "-t", "2", "-c:v", "libx264", "-c:a", "aac", str(path)], check=True)
        page.set_input_files(selector, path)
        if selector == "#file":
            page.wait_for_selector("#convert:enabled")
            page.click("#compose")
            page.wait_for_selector("#watch:enabled")
    page.wait_for_selector("#parts li:nth-child(2)")
    requests = []
    page.on("request", lambda request: requests.append((request.method, request.url)))
    page.context.set_offline(False)
    page.locator("#caption").press_sequentially("Merhaba")
    page.click("#undo")
    assert page.input_value("#caption") == ""
    page.click("#redo")
    assert page.input_value("#caption") == "Merhaba"
    page.click("#clearCaption")
    assert page.input_value("#caption") == ""
    page.click("#undo")
    assert page.input_value("#caption") == "Merhaba"

    def preview():
        return page.locator("#scene").evaluate("canvas => canvas.toDataURL()")

    wait_for(page, "document.querySelector('#scene').getContext('2d').getImageData(0, 0, 1, 1).data[0] > 180")
    without_logo = preview()
    page.set_input_files("#imageFile", "demo/icon-192.png")
    page.wait_for_selector("#unbrand:enabled")
    with_logo = preview()
    assert with_logo != without_logo
    assert page.inner_text("#logoName") == "icon-192.png"
    page.click("#unbrand")
    assert preview() == without_logo
    page.click("#undo")
    assert preview() == with_logo
    page.click("#redo")
    assert preview() == without_logo
    page.set_input_files("#imageFile", "demo/icon-192.png")
    page.wait_for_selector("#unbrand:enabled")
    assert preview() == with_logo
    assert page.evaluate("document.querySelector('#mix').scrollWidth <= document.querySelector('#mix').clientWidth")
    page.evaluate("""() => {
        Object.defineProperty(navigator, 'canShare', {value: ({files}) => files.length === 1});
        Object.defineProperty(navigator, 'share', {value: async ({files}) => {
            window.sharedMontage = {name: files[0].name, type: files[0].type, size: files[0].size};
        }});
    }""")
    page.click("#renderMix")
    page.wait_for_selector("#mixSave")
    with page.expect_download() as dl:
        page.click("#mixSave")
    output = dl.value.path()
    for t, channel in [(1, 0), (3, 2)]:
        pixels = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(output), "-ss", str(t),
                                          "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"])
        assert pixels[channel] > 180 and max(pixels[1::3]) > 180
    page.click("#mixShare")
    shared = page.evaluate("window.sharedMontage")
    assert shared["name"] == dl.value.suggested_filename
    assert shared["size"] == output.stat().st_size
    if core:
        assert shared["type"] == "video/webm"
        page.click("#mixMp4")
        assert page.locator("#mixSave").is_visible()
        try:
            wait_for(
                page, "document.querySelector('#mixMp4').textContent === 'MP4’e dönüştür'",
                timeout=120,
            )
        except AssertionError as error:
            raise AssertionError((page.inner_text("#mixOutputStatus"), requests)) from error
        assert page.locator("#mixSave").get_attribute("download") == "StreamForge.mp4", (
            page.inner_text("#mixOutputStatus"), requests,
        )
        with page.expect_download() as converted:
            page.click("#mixSave")
        mp4 = converted.value.path()
        streams = json.loads(subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries",
            "stream=codec_name,width,height:format=duration", "-of", "json", str(mp4),
        ]))
        assert {stream["codec_name"] for stream in streams["streams"]} == {"h264", "aac"}
        assert streams["streams"][0]["width"] == 320 and streams["streams"][0]["height"] == 180
        assert 3.8 < float(streams["format"]["duration"]) < 4.4
        page.click("#mixShare")
        assert page.evaluate("window.sharedMontage.type") == "video/mp4"
    page.click("#exitMix")
    wait_for(page, "document.querySelector('#caption').value === ''")

    unexpected = [(method, url) for method, url in requests if method != "GET" or not (
        url.startswith("blob:") or url == "http://127.0.0.1:8255/icon.svg" or
        (core and (url == "http://127.0.0.1:8255/convert.js" or url.startswith(
            "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core."
        )))
    )]
    assert not unexpected, unexpected
    assert not errors, errors
    print(dl.value.suggested_filename)
    browser.close()
