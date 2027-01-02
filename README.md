# StreamForge — VOD media pipeline

StreamForge v0.2 is a local video-on-demand engineering demonstration: ingest MP4, queue offline transcoding, generate and validate HLS variants, then stream them in a browser. The original v0.1 pipeline is preserved. This release adds a PostgreSQL queue and live operational metrics.

![Live StreamForge v0.2 dashboard during HLS playback](docs/demo-screenshot.png)

## Capabilities

- MP4 upload (100 MB / 120 seconds, source up to 3840×2160) or original silent FFmpeg demo pattern.
- Separate API and worker; PostgreSQL persistence with atomic `FOR UPDATE SKIP LOCKED` claiming. SQLite remains the portable fallback.
- H.264 360p/720p HLS with aligned two-second keyframes, measured segment bandwidth and atomic output publication.
- HLS.js playback with automatic or manual quality selection. Local assets; no CDN dependency for demo playback.
- Job history, attempts, retry, recovery from interrupted single-worker jobs, processing time, real segment count/size, database and worker heartbeat.
- PostgreSQL session advisory lock prevents a second healthy worker instance. Exactly one worker is supported; no distributed fault-tolerance guarantee.

## Architecture

```mermaid
flowchart LR
  U[Browser / upload] --> API[FastAPI]
  API --> Q[(PostgreSQL or SQLite)]
  API --> S[(Original MP4)]
  Q --> W[Single Python worker]
  S --> W
  W --> F[FFmpeg 360p + 720p]
  F --> H[(HLS master and segments)]
  W --> Q
  H --> API --> P[HLS.js player]
  Q --> M[Operational dashboard]
```

The worker claims a queued row atomically, processes the source into a staging directory and publishes only after both variants validate. A failed job can be retried explicitly. On worker restart, interrupted jobs become retryable; already published variants can be reused. Heartbeat age is a liveness hint, not a guarantee of successful encoding. The dashboard reports measurements from the database and files, not mock values.

## Run with Docker Compose (recommended)

```bash
(umask 077; test -e .env || printf "STREAMFORGE_DB_PASSWORD=%s\n" "$(openssl rand -hex 24)" > .env)
docker compose up --build -d
docker compose ps
```

Open http://localhost:8010. Select **Örnek video üret**, wait for **Hazır**, then **Oynat**. Use the quality selector and inspect the media details. API documentation: http://localhost:8010/docs.

`streamforge-v02` is a distinct Compose project, with separate database/media volumes and port 8010. Existing v0.1 containers, files and volumes are not modified. Data from v0.1 is not automatically imported. `docker compose stop` preserves data. The database password is supplied through a local, ignored .env file. For a previously initialized v0.2 database, use its existing password rather than generating a new one; changing the .env file alone does not rotate the PostgreSQL role password. The DB port is not published, and the API is bound to loopback. Never expose this setup as a public service.

See [BASLAT.md](BASLAT.md) for Turkish WSL instructions and a live demonstration checklist.

## Portable Python mode

Install Python 3.12 and FFmpeg with libx264/ffprobe. Without `STREAMFORGE_DATABASE_URL`, the application uses SQLite and `./data`. Existing SQLite job tables receive an additive schema migration; old rows are preserved. To use PostgreSQL, set that environment variable in both processes and use the same media directory. Use an empty dedicated database for the demo. The app does not silently move SQLite data into PostgreSQL.

```bash
python -m pip install -r requirements.txt
python -m uvicorn streamforge.api:app --host 127.0.0.1 --port 8000
```

In a second terminal (same directory):

```bash
python -m streamforge.worker
```

Open http://127.0.0.1:8000. Run exactly one worker.

## REST API

| Method | Path | Result |
|---|---|---|
| GET | `/api/health` | API/database connectivity |
| GET | `/api/system` | Queue counts, DB engine, worker heartbeat, published duration, average encode time |
| POST | `/api/demo` | Generate a synthetic video and queue |
| POST | `/api/jobs` | Multipart upload (`file`), HTTP 202 |
| GET | `/api/jobs` | Job history |
| GET | `/api/jobs/{id}` | Job status and processing timing |
| GET | `/api/jobs/{id}/media-info` | Actual segment count and size per ready rendition |
| POST | `/api/jobs/{id}/retry` | Retry failed jobs |
| GET | `/media/{id}/master.m3u8` | Published master playlist |

## Verification

```bash
python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
python tests/http_smoke.py
```

PostgreSQL tests require a **dedicated disposable empty test database**, never an existing deployment. Set `STREAMFORGE_DATABASE_URL` to that database and `STREAMFORGE_TEST_DB=1` before running the same commands. CI configuration includes PostgreSQL 16 and SQLite jobs. The workflow runs on pushes and pull requests.

Optional browser smoke (requires a compatible Chromium with H.264 playback):

```bash
python -m pip install playwright
python -m playwright install chromium
python tests/browser_smoke.py
```

`CHROMIUM_PATH` may identify installed Chromium. This tests decoded frames at both resolutions, not just selector labels.

See [VERIFY.md](VERIFY.md) for actual verification results and outstanding checks.

## Limits and next milestones

This is a local VOD prototype, not production OTT infrastructure. Only one worker is supported; PostgreSQL claim locking alone does not solve distributed failure recovery. Shared media storage is local, and the player is served by the API. Authentication, quotas, sandboxed FFmpeg, production upload hardening, CDN/object storage, distributed worker leases/fencing, live streaming and network-throttled ABR benchmarking are not implemented. The next milestones should follow measured requirements, not unverified feature claims.

See [SECURITY.md](SECURITY.md) for the security boundary.

## References

- [FFmpeg HLS muxer](https://ffmpeg.org/ffmpeg-formats.html#hls-2)
- [HLS.js](https://github.com/video-dev/hls.js)
- [Apple HLS](https://developer.apple.com/documentation/http-live-streaming)
- [PostgreSQL row locking](https://www.postgresql.org/docs/16/sql-select.html)

HLS.js 1.6.13 is vendored with its Apache-2.0 license. Demo video is generated locally; no copyrighted media is downloaded.

## Static player demo

[Open the GitHub Pages player](https://lvntbk.github.io/StreamForge/). Edit
`demo/` on `main`. GitHub Actions publishes the committed demo.
Run `python -m http.server 8255 --bind 127.0.0.1 --directory demo` for local testing.
The static gallery uses pre-encoded samples. Files selected by visitors stay
in their browser. MP4 export downloads the integrity-pinned FFmpeg engine
from jsDelivr on demand and requires WebAssembly. Conversion is limited to
100 MB, 120 seconds and 3840 × 2160 pixels by area, with output up to 1080p.
Choose 360p, 720p or 1080p and a compression preset. Smaller sources stay at
their original size or below. Output size can increase for efficient inputs.

The static gallery adds a native 1080p rendition to each sample. The Python
worker still uses its 360p and 720p profiles. On HLS.js, network presets pace
delivery of downloaded segments at 1.2, 4 or 20 Mbps and restart automatic
selection at the current playhead. These are illustrative limits, not cellular
network measurements. The dashboard samples playback every second and keeps
30 readings. Segment speed includes simulated delay and browser caching.
Segment bitrate uses the size and duration of the playing segment. Local files
show buffer and rendered frame rate only.
With the server running, use `CHROMIUM_PATH=/usr/bin/chromium python tests/demo_browser.py`
with Playwright installed to test the dashboard.

Push to `main` to start the **Test and publish** workflow. SQLite,
PostgreSQL and Chromium checks must pass before it uploads and deploys the
committed `demo/` directory. To enable deployment, select **GitHub Actions**
under **Settings → Pages → Source** and allow **main** under **Settings →
Environments → github-pages → Deployment branches and tags**. Run **Test and
publish** on `main` from the Actions tab to verify the setup. The workflow checks the deployed commit in `revision.txt`, the app
shell, manifest and sample stream. Pull requests run the same tests.
Everything committed under `demo/` is public. Keep private media,
configuration, test fixtures and credentials outside that directory.

### Mobile studio

Use **Video seç** or **Stüdyo** to open a local file. Set clip start and end
in seconds or drag the two handles. Preview plays the time selection. Rotation,
center cropping and audio removal apply during export. The playback speed
control (0.5–2×) only changes the preview. **Kare al** saves the current source
frame as JPEG. Fullscreen and picture-in-picture depend on browser support.

- **Paylaşım ayarı** offers Instagram Reels, TikTok and YouTube Shorts
  (centered 9:16 MP4, up to 1080 pixels tall) and WhatsApp (original
  aspect, up to 720 pixels tall, 10 MB cap). These are app defaults.
  Presets preserve trim, rotation and mute. No video is posted automatically.
- MP4 supports rotation, crop, mute, resolution and compression controls.
  Select **Hedef boyut** to cap MP4 output at 10, 25 or 50 decimal MB.
  The encoder adjusts video bitrate for the selected duration and reserves
  space for audio unless muted. Files can be smaller than the cap. If the
  encoded file exceeds it, the app suggests a shorter clip or a larger cap.
  **Sınır yok** restores the manual quality presets.
- GIF uses up to 10 seconds at 10 fps, with each dimension capped at 480 pixels.
- MP3 requires an audio track. Downloads preserve the original local file.

On HTTPS or localhost, open the app online once to cache the interface.
Use **Kur** in a supported browser or Safari's Share → Add to Home Screen.
Offline launch, local playback and frame capture work while the browser
retains the cache. Gallery playback and FFmpeg exports need network access.
The service worker only caches a fixed list of interface assets. Theme and
language preferences use local storage. User video and exports stay in memory
until replaced or the page is closed. Save exports before navigating away.

With the local demo server running, run
`CHROMIUM_PATH=/usr/bin/chromium python tests/studio_browser.py` for a mobile
and offline smoke test in Chromium. To test real MP4 exports, set
`FFMPEG_CORE_DIR` to the local `@ffmpeg/core@0.12.10/dist/umd` directory
and run `CHROMIUM_PATH=/usr/bin/chromium python tests/size_browser.py`.

### Montage

Open a local clip and choose **Klipleri birleştir · Yazı ve logo**. The first
clip uses its selected time range. Append whole clips, reorder or remove them,
and preview a shared caption and logo. Undo and redo apply within this dialog.
The canvas uses the first video's aspect ratio and at most 1280 pixels on the
long edge. Other clips fit with black bars. The mute setting applies globally.
MP4 compression, crop, rotation and sharing presets apply to single exports only.

Recording uses MediaRecorder in real time (MP4 or WebM depending on browser).
Keep the tab visible while recording. Download the result or use **Paylaş**
to open the system share menu where file sharing is supported. When recording
produces WebM, **MP4’e dönüştür** creates an H.264/AAC MP4 on the device.
Conversion downloads the FFmpeg engine and leaves the original WebM available
until it succeeds. Download or share before closing. Use **Kes**
next to a clip to set its own start and end. Text and logo ranges use montage
time. An empty end shows the layer through the end of the montage.

Choose **Taslağı cihazda sakla** to keep one draft in browser storage. It
includes original clips, the logo and edit settings. The app then saves
changes automatically. Wait for the saved message before leaving. Reopen it
with **Taslağa devam et**, or remove it with **Taslağı sil**. Clearing browser
data removes the draft. Inputs are limited to five videos totaling 100 MB and
two minutes of selected playback. Test with
`python tests/mix_browser.py` while serving the demo on port 8255. Set
`FFMPEG_CORE_DIR` as described above to also verify the WebM-to-MP4 fallback.
