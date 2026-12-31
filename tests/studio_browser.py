"""Local smoke test for the installed shell and device-only editing UI."""
import os
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

from demo_wait import wait_for


def run():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        video = Path(tmp) / "input.mp4"
        subprocess.run([
            "ffmpeg", "-v", "error", "-f", "lavfi", "-i",
            "testsrc2=size=320x180:duration=3", "-c:v", "libx264",
            "-threads", "2", str(video)
        ], check=True)
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        context = browser.new_context(viewport={"width": 375, "height": 812},
                                      is_mobile=True, has_touch=True)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto("http://127.0.0.1:8255/")
        wait_for(page, "!!navigator.serviceWorker.controller")
        page.evaluate("""() => {
          const event = new Event('beforeinstallprompt', {cancelable:true});
          event.prompt = () => Promise.reject(new Error('Unavailable'));
          window.dispatchEvent(event);
        }""")
        page.click("#install")
        page.wait_for_selector("#guide[open]")
        assert "Ana Ekrana Ekle" in page.inner_text("#guide")
        page.click("#guide button")
        page.evaluate("window.dispatchEvent(new Event('appinstalled'))")
        assert page.locator("#install").is_hidden()
        page.click("#language")
        assert page.locator("#choose").inner_text() == "Open video"
        page.click("#theme")
        context.set_offline(True)
        page.reload(wait_until="domcontentloaded")
        assert page.locator("html").get_attribute("lang") == "en"
        assert "light" in page.locator("html").get_attribute("class")
        page.locator("#file").set_input_files(video)
        page.wait_for_selector("#convert:enabled")
        page.click("[data-tab=export]")
        assert page.locator("#exportRange").is_visible()
        page.click("#rangeEdit")
        assert page.locator("#trim").is_visible()
        page.locator("#seek").focus()
        page.keyboard.press("Home")
        page.keyboard.press("PageUp")
        wait_for(page, "v.currentTime > 0.1")
        for width in (320, 375, 430, 820, 1280):
            page.set_viewport_size({"width": width, "height": 820})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.fill("#begin", "2")
        page.fill("#end", "1")
        page.click("#convert")
        assert "Check the start" in page.locator("#msg").inner_text()
        page.click("#resetTrim")
        page.fill("#end", "1")
        page.select_option("#rate", "2")
        page.click("#preview")
        wait_for(page, "v.paused && Math.abs(v.currentTime-1)<0.05")
        assert page.evaluate("v.playbackRate") == 2
        with page.expect_download() as download:
            page.click("#still")
        frame = Path(tmp) / "frame.jpg"
        download.value.save_as(frame)
        assert frame.read_bytes().startswith(b"\xff\xd8")
        page.select_option("#format", "gif")
        for preset in ("reels", "tiktok", "shorts"):
            page.select_option("#preset", preset)
            assert page.input_value("#format") == "mp4"
            assert page.input_value("#crop") == "portrait"
            assert page.input_value("#resolution") == "1080"
            assert page.input_value("#targetMB") == "0"
            assert page.input_value("#end") == "1"
        page.select_option("#preset", "whatsapp")
        assert page.input_value("#targetMB") == "10"
        assert page.input_value("#crop") == "original"
        assert page.input_value("#resolution") == "720"
        assert not page.locator("#compression").is_visible()
        assert "automatically" in page.inner_text("#sizeHint")
        page.select_option("#targetMB", "0")
        assert page.input_value("#preset") == ""
        assert page.locator("#compression").is_visible()
        page.select_option("#format", "mp3")
        assert not page.locator("#targetMB").is_visible()
        assert not page.locator("#crop").is_visible()
        page.select_option("#format", "gif")
        assert page.locator("#crop").is_visible()
        assert not page.locator("#targetMB").is_visible()
        assert not page.locator("#resolution").is_visible()
        assert not errors, errors
        browser.close()
        print("PASS: offline launch, preferences, clip validation, frame capture and mobile UI")


if __name__ == "__main__":
    run()
