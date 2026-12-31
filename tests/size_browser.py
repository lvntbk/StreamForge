"""Run with the demo on port 8255 and FFMPEG_CORE_DIR pointing to @ffmpeg/core 0.12.10 dist/umd."""
import json
import os
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright


def run():
    core = Path(os.environ["FFMPEG_CORE_DIR"])
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        source = Path(tmp) / "noise.mp4"
        subprocess.run([
            "ffmpeg", "-v", "error", "-f", "lavfi", "-i",
            "testsrc2=size=640x360:rate=20,noise=alls=50:allf=t",
            "-f", "lavfi", "-i", "sine=frequency=440", "-t", "34",
            "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28",
            "-threads", "2", "-c:a", "aac", str(source)
        ], check=True)
        print("Source bytes", source.stat().st_size, flush=True)
        assert 10e6 < source.stat().st_size < 100e6
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        context = browser.new_context(service_workers="block", viewport={"width": 375, "height": 812})
        context.route("https://cdn.jsdelivr.net/**", lambda route: route.fulfill(
            path=core / route.request.url.split("/")[-1], headers={"Access-Control-Allow-Origin": "*"}))
        page = context.new_page()
        page.on("console", lambda msg: print(msg.text, flush=True) if msg.type == "error" else None)
        page.goto("http://127.0.0.1:8255/")
        page.locator("#file").set_input_files(source)
        page.wait_for_selector("#convert:enabled")
        for limit, start, muted in [(10, 2, False), (25, 31, True), (50, 31, False)]:
            page.fill("#begin", str(start))
            page.select_option("#preset", "whatsapp" if limit == 10 else "reels")
            if limit != 10:
                page.select_option("#targetMB", str(limit))
            page.locator("#mute").set_checked(muted)
            assert not page.locator("#save").is_visible()
            page.click("#convert")
            page.wait_for_selector("#progress", state="hidden", timeout=300000)
            assert page.locator("#save").is_visible(), page.inner_text("#msg")
            with page.expect_download() as event:
                page.click("#save")
            result = event.value.path()
            info = json.loads(subprocess.check_output([
                "ffprobe", "-v", "error", "-show_entries", "stream=codec_type,duration,width,height",
                "-of", "json", str(result)
            ]))
            streams = {s["codec_type"]: float(s["duration"]) for s in info["streams"]}
            print(limit, result.stat().st_size, streams, flush=True)
            video = next(s for s in info["streams"] if s["codec_type"] == "video")
            ratio = 16/9 if limit == 10 else 9/16
            assert abs(video["width"] / video["height"] - ratio) < 0.01
            assert result.stat().st_size <= limit * 1e6
            assert abs(streams["video"] - (34 - start)) < 0.15
            assert ("audio" in streams) == (not muted)
        browser.close()


if __name__ == "__main__":
    run()
