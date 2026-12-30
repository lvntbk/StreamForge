"""Optional local dashboard check. Run with the static server from README on 8255."""
import os
import time

from playwright.sync_api import sync_playwright


def wait_for(page, expression, timeout=35):
    # Page CSP forbids the eval used internally by Playwright wait_for_function.
    end = time.monotonic() + timeout
    while not page.evaluate(expression):
        if time.monotonic() >= end:
            raise AssertionError(expression)
        page.wait_for_timeout(200)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:8255/")
    page.locator("#start").click()
    wait_for(page, "document.querySelector('video').currentTime > 0.1")
    for profile, height in (("1.2", 360), ("20", 1080)):
        page.select_option("#network", profile)
        wait_for(page, f"document.querySelector('video').videoHeight === {height}")
        wait_for(page, """[...document.querySelectorAll('output')].every(
          item => item.textContent !== '—')""")
        assert page.locator("nav button").first.get_attribute("aria-pressed") == "true"
    page.select_option("#network", "0")
    for height in (360, 720, 1080):
        page.get_by_role("button", name=f"{height}p", exact=True).click()
        wait_for(page, f"document.querySelector('video').videoHeight === {height}")
    for width in (320, 375, 768, 1280):
        page.set_viewport_size({"width": width, "height": 800})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    browser.close()
    print("PASS: simulated delivery, adaptive and manual playback, charts, responsive layout")
