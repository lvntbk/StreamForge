"""Offline checks for the public release directory."""
import json
import struct
import subprocess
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

    def test_installable_under_project_path(self):
        manifest = json.loads((ROOT / "app.webmanifest").read_text())
        self.assertEqual(manifest["start_url"], "./")
        self.assertEqual(manifest["scope"], "./")
        self.assertEqual(manifest["display"], "standalone")
        self.assertEqual({i["sizes"] for i in manifest["icons"]}, {"192x192", "512x512"})
        for icon in manifest["icons"]:
            raw = (ROOT / icon["src"]).read_bytes()
            width, height = struct.unpack(">II", raw[16:24])
            self.assertEqual(f"{width}x{height}", icon["sizes"])

    def test_gallery(self):
        for folder in ("hls", "sunset"):
            root = ROOT / folder
            master = (root / "master.m3u8").read_text().splitlines()
            reference = None
            for level in ("360", "720", "1080"):
                self.assertIn(f"{level}/index.m3u8", master)
                lines = (root / level / "index.m3u8").read_text().splitlines()
                self.assertIn("#EXT-X-ENDLIST", lines)
                segments = [s for s in lines if s and not s.startswith("#")]
                self.assertTrue(segments)
                durations = [s for s in lines if s.startswith("#EXTINF:")]
                if reference is None:
                    reference = durations
                self.assertEqual(durations, reference)
                self.assertEqual(len(segments), len(durations))
                dimensions = subprocess.check_output([
                    "ffprobe", "-v", "error", "-select_streams", "v:0",
                    "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x",
                    str(root / level / segments[0])
                ], text=True).splitlines()[0].strip()
                self.assertEqual(dimensions, f"{int(level) * 16 // 9}x{level}")
                for segment in segments:
                    self.assertRegex(segment, r"^segment_[0-9]+\.ts$")
                    self.assertGreater((root / level / segment).stat().st_size, 0)
