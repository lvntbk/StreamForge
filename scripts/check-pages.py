"""Check the revision and core assets served by a GitHub Pages deployment."""
import argparse
import json
import time
from urllib.error import URLError
from urllib.parse import urljoin
from urllib.request import Request, urlopen


def check(site, revision):
    def get(path, limit=256_000):
        target = urljoin(site, path) + "?release=" + revision
        request = Request(target, headers={"Cache-Control": "no-cache"})
        with urlopen(request, timeout=8) as response:
            return response.read(limit)

    if get("revision.txt").decode().strip() != revision:
        raise ValueError("Expected revision has not reached Pages yet")
    html = get("").decode()
    if "<title>StreamForge" not in html or "app.webmanifest" not in html:
        raise ValueError("Unexpected app shell")
    manifest = json.loads(get("app.webmanifest"))
    if manifest.get("start_url") != "./" or manifest.get("display") != "standalone":
        raise ValueError("Unexpected PWA manifest")
    if not get("sw.js"):
        raise ValueError("Service worker is empty")
    master = get("sunset/master.m3u8").decode()
    variant = get("sunset/360/index.m3u8").decode()
    if not master.startswith("#EXTM3U") or "360/index.m3u8" not in master:
        raise ValueError("Sample master playlist is invalid")
    if not variant.startswith("#EXTM3U"):
        raise ValueError("Sample variant playlist is invalid")
    if "segment_0000.ts" not in variant.splitlines() or get("sunset/360/segment_0000.ts", 1) != b"G":
        raise ValueError("Sample transport stream is unavailable")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("revision")
    args = parser.parse_args()
    for attempt in range(1, 9):
        try:
            check(args.url.rstrip("/") + "/", args.revision)
        except (URLError, OSError, ValueError) as error:
            print(f"Attempt {attempt}: {error}", flush=True)
            if attempt == 8:
                raise SystemExit(1)
            time.sleep(5)
        else:
            print(f"Verified Pages deployment {args.revision}")
            break
