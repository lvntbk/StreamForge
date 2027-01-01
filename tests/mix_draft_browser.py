"""Verify saved montage, per-clip trim and timed overlays in Chromium."""
import os
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

from demo_wait import wait_for


def frame(path, seconds):
    return subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path), "-ss", str(seconds),
        "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-",
    ])


with tempfile.TemporaryDirectory() as directory, sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page(viewport={"width": 375, "height": 812})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:8255/")
    wait_for(page, "!!navigator.serviceWorker.controller")

    for target, color in [("#file", "red"), ("#extra", "blue")]:
        filename = Path(directory) / f"{color}.mp4"
        subprocess.run([
            "ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"color={color}:s=320x180",
            "-t", "2", "-c:v", "libx264", str(filename),
        ], check=True)
        page.set_input_files(target, filename)
        if target == "#file":
            page.wait_for_selector("#convert:enabled")
            page.click("#compose")
            page.wait_for_selector("#watch:enabled")

    page.wait_for_selector("#parts li:nth-child(2)")
    page.locator("#parts li").nth(1).get_by_role("button", name="Kes", exact=True).click()
    page.fill("#clipIn", "0.5")
    page.fill("#clipOut", "1.5")
    page.click("#applyClipTrim")
    assert page.locator("#mixSeek").get_attribute("max") == "3"
    page.fill("#caption", "Merhaba")
    page.click("#captionTiming summary")
    page.fill("#captionEnd", "1.4")
    page.fill("#captionStart", "0.5")
    page.locator("#captionStart").press("Tab")
    page.set_input_files("#imageFile", "demo/icon-192.png")
    page.wait_for_selector("#unbrand:enabled")
    page.click("#logoTiming summary")
    page.fill("#logoStart", "1.5")
    page.fill("#logoEnd", "2.6")
    page.locator("#logoEnd").press("Tab")

    page.click("#saveMixDraft")
    page.wait_for_selector("#deleteMixDraft")
    page.fill("#caption", "Merhaba tekrar")
    wait_for(page, "document.querySelector('#draftStatus').textContent.includes('kaydedildi')")
    page.context.set_offline(True)
    page.reload(wait_until="domcontentloaded")
    page.click("#resumeMix")
    page.wait_for_selector("#watch:enabled")
    assert page.input_value("#caption") == "Merhaba tekrar"
    assert page.input_value("#captionStart") == "0.5"
    assert page.input_value("#logoEnd") == "2.6"
    assert page.inner_text("#logoName") == "icon-192.png"
    assert page.locator("#mixSeek").get_attribute("max") == "3"
    page.click("#renderMix")
    page.wait_for_selector("#mixSave")
    with page.expect_download() as download:
        page.click("#mixSave")

    result = download.value.path()
    for seconds, color_channel, caption, logo in [
        (0.2, 0, False, False),
        (0.9, 0, True, False),
        (1.7, 0, False, True),
        (2.3, 2, False, True),
        (2.8, 2, False, False),
    ]:
        pixels = frame(result, seconds)
        assert pixels[color_channel] > 180
        white_text = any(
            min(pixels[(y * 320 + x) * 3:(y * 320 + x) * 3 + 3]) > 175
            for y in range(142, 168) for x in range(60, 260)
        )
        logo_pixels = any(
            pixels[(y * 320 + x) * 3 + 1] > 60
            for y in range(8, 43) for x in range(270, 307)
        )
        assert (white_text, logo_pixels) == (caption, logo), seconds

    page.once("dialog", lambda dialog: dialog.accept())
    page.click("#deleteMixDraft")
    wait_for(page, "document.querySelector('#deleteMixDraft').hidden")
    page.reload(wait_until="domcontentloaded")
    assert page.locator("#resumeMix").is_hidden()
    assert not errors, errors
    print("PASS: draft restore and deletion, clip trim, timed caption and logo")
    browser.close()
