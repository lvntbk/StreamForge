# Verification record — 30 December 2026

Original v0.2 was verified in the development environment with Python 3.12, FFmpeg, a real PostgreSQL 16.2 server and Chromium headless. No simulated job results were used.

| Check | Result |
|---|---|
| SQLite integration/queue suite | 9 passed (including local HTTP security checks) |
| PostgreSQL integration/queue suite | 8 passed, 1 SQLite-only migration test skipped (including local HTTP security checks) |
| Concurrent claim (8 callers, exactly one winner) | Passed on both stores |
| Single PostgreSQL worker guard | Passed; second worker lock rejected |
| Legacy SQLite schema upgrade | Passed; original row preserved |
| Failed upload, retry, interrupted job recovery | Passed |
| Actual HTTP + separate worker (SQLite) | Passed |
| Actual HTTP + separate worker (PostgreSQL) | Passed |
| API/worker restart, ready media still available | Passed on both stores |
| Actual Chromium HLS playback (PostgreSQL) | Passed; decoded 360p and 720p frames and manually switched between them |
| New dashboard | Captured live in [demo-screenshot.png](docs/demo-screenshot.png) during playback |
| Docker Compose on the user's Windows/WSL system | Original v0.2 Docker build and API/database/worker health confirmed on Windows/WSL; updated configuration not yet verified there |
| GitHub Actions CI execution | See Actions for current run status |
| Throttled-network ABR/performance, distributed workers, production hardening | Not claimed or tested |

In the captured local demonstration the 12-second video resulted in 6 segments per variant, about 1.02 MB (360p) and 3.10 MB (720p). The observed processing time was 2.8 seconds; this is a single local observation, not a benchmark or SLA.

## Local verification checklist

Follow BASLAT.md in Windows/WSL: `docker compose up --build -d`, inspect `docker compose ps`, validate `/api/health` and `/api/system`, create a demo, play both resolutions, restart services and confirm persistence. Use a dedicated test database and retain existing volumes.

## Publication security review

- Python dependency audit: no known vulnerabilities reported for the resolved application requirements.
- HLS.js 1.6.13 npm audit: no known vulnerabilities reported.
- Static Python review: no medium or high severity findings; subprocess calls reviewed for fixed executable, argument list and protocol restrictions.
- Local HTTP tests reject unexpected hosts and cross-origin browser writes.
- Audit results are point-in-time checks, not a guarantee of security. See SECURITY.md.
