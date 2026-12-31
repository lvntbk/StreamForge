# Security boundary

The public GitHub Pages site serves the static `demo/` directory. Video and logo
files are processed in the browser. The demo fetches its interface, sample
media and the FFmpeg engine over HTTPS. The service worker caches a fixed set
of interface assets.

The separate Compose API binds to 127.0.0.1 and the database is not published. The API rejects unexpected Host headers and cross-origin browser writes. This is not authentication; do not expose the service to other machines or the internet.

Use a generated local database password in .env and never commit that file. The CI database uses an ephemeral test credential. The application is not designed to accept untrusted media on a public network: authentication, rate limits, disk quotas, processing isolation and hardened upload handling are future requirements. Keep the container images, FFmpeg and Python/JavaScript dependencies patched.

Report security issues privately to the repository maintainer rather than publishing credentials or exploit details.
