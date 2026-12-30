"""Offline checks for the public release directory."""
import unittest
from pathlib import Path
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parents[1] / "demo"


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.assets = []
        self.policy = ""

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "script":
            self.assets.append(attributes["src"])
        if tag == "link":
            self.assets.append(attributes["href"])
        if attributes.get("http-equiv") == "Content-Security-Policy":
            self.policy = attributes["content"]


class DemoTests(unittest.TestCase):
    def test_local_assets_and_policy(self):
        page = Page()
        page.feed((ROOT / "index.html").read_text())
        self.assertIn("default-src 'none'", page.policy)
        self.assertIn("script-src 'self'", page.policy)
        self.assertNotIn("unsafe-eval", page.policy)
        self.assertIn("local.js", page.assets)
        for asset in page.assets + ["convert.js", "poster.jpg", "sunset.jpg"]:
            self.assertEqual(Path(asset).name, asset)
            self.assertGreater((ROOT / asset).stat().st_size, 0)

    def test_gallery(self):
        for folder in ("hls", "sunset"):
            root = ROOT / folder
            master = (root / "master.m3u8").read_text().splitlines()
            for level in ("360", "720"):
                self.assertIn(f"{level}/index.m3u8", master)
                lines = (root / level / "index.m3u8").read_text().splitlines()
                self.assertIn("#EXT-X-ENDLIST", lines)
                segments = [s for s in lines if s and not s.startswith("#")]
                self.assertTrue(segments)
                for segment in segments:
                    self.assertRegex(segment, r"^segment_[0-9]+\.ts$")
                    self.assertGreater((root / level / segment).stat().st_size, 0)
