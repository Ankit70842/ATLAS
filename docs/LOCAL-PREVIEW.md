# ATLAS v0.1.0 — Windows Local Preview

ATLAS displays a Cesium Earth with aircraft, calculated satellite predictions,
vessels, model weather and earthquakes, plus local search, Inspector, a shared
UTC timeline, regional summaries and bounded CSV/GeoJSON exports.

ATLAS v0.1.0 is a local preview, not an official monitoring, emergency warning or
production intelligence service. It does not provide real-time global coverage.

## Start and stop

1. Install **Windows x64 CPython 3.12** with its `py` launcher. Windows 11 is the
   target. This bundle is dependency-aware, not a self-contained executable.
2. Extract the entire ZIP to a writable folder. Run **Setup ATLAS.cmd** once.
   Setup creates `backend/.venv` and installs pinned bundled wheels without network
   access. It does not install Python or require administrator privileges.
3. Run **Start ATLAS.cmd**. Your default browser opens after the server is ready at
   `http://127.0.0.1:8001`. Keep that window open; **Ctrl+C** stops the server.
   No Node installation or second terminal is needed at runtime.

Windows **Ctrl+Break** is also supported. If the shell asks “Terminate batch job?”,
answer Y after the server has shut down. The browser tab can then be closed.

If Python is installed without `py`, set the shell variable `ATLAS_PYTHON` to its
absolute `python.exe` path before setup. Only Windows x64 CPython 3.12 is accepted.

The launcher runs Uvicorn in its foreground process, without reload or child server
processes. A second launch reopens an identified existing preview. It never kills
an unrelated application. To use another port, run `"Start ATLAS.cmd" --port 8002`.
`--no-browser` suppresses browser opening. Closing the browser does not stop ATLAS.

## Offline demo and configuration

Default launch explicitly selects synthetic fixtures for all five layers, disables
OpenSky and remote place search, and serves bundled Natural Earth imagery. No paid
account, network or credential is required after Python is installed and setup is
complete. Enable layers in Layers. **Synthetic timeline demo** loads the bounded
historical scenario. Coordinate search works offline; place-name geocoding requires
optional server configuration. Demo data never represent actual tracked objects.

Settings persist in browser local storage for the same origin/port. Offline Earth
is coarse (levels 0–2). Optional OpenStreetMap is an online street map, with visible
credits, usage restrictions and no availability guarantee. It discloses viewed
areas to its operator. Failed online imagery falls back to Natural Earth. No online
tiles are bundled, prefetched or available for offline download. A saved online
selection can make network requests on the next browser session; select Offline
Earth for a wholly local session.

`"Start ATLAS.cmd" --live` uses explicitly configured shell environment variables.
It does not load `.env` files. Read `.env.example` and the repository README before
enabling any provider. Missing configuration leaves sources unavailable; failures
never silently substitute demo data. This release build contains no ion token.
Ion requires a separate rebuild with an appropriately restricted browser-public
token; the reproducible release packaging command intentionally excludes tokens.
Never put private credentials in `VITE_*` variables or frontend code.

## Data and export limits

UTC occurrence, observation, retrieval, model validity and satellite prediction
times have different meanings. History/caches are process-local and non-durable;
shutdown loses retained observations. CelesTrak's on-disk cooldown is an exception
and must not be deleted to bypass quotas. Historical gaps remain missing. Satellite
positions are SGP4 visualization predictions, not precise tracking. Weather is a
model, not a station observation. Regional summaries describe available samples,
not complete coverage or risk. USGS revisions cannot reconstruct earlier reporting.

Exports are limited to approved synthetic fixtures and USGS events, at most 1000
records / 2 MiB. Restricted mixed sets fail closed. Real aircraft, vessel, orbital
and weather exports remain disabled. CSV formula protection and coordinate/time
validation do not replace independent review of exported data.

## Troubleshooting and security

- Missing Python/dependencies: run setup with Windows x64 CPython 3.12 installed.
- Missing requirements/wheelhouse: re-extract the complete corrected ZIP into a
  fresh writable folder, then run its Setup ATLAS.cmd. The bundled filename is
  `backend\requirements-preview.txt`; `backend\requirements-preview\.txt` is a
  different, invalid path. Setup checks the requirements/wheels before creating
  the venv and uses quoted absolute paths derived from the script location.
  Both launchers can be called from an unrelated working directory. The venv
  interpreter is generated during setup, rather than shipped inside the ZIP.
- Port occupied: close your earlier ATLAS window or choose another port. No other
  processes are stopped. A live server already running is reused regardless of the
  second launch's requested demo/live mode; stop it first to change configuration.
- Missing build/assets: extract the full ZIP again; preserve `frontend/dist/cesium`.
- Globe failure: check browser WebGL support, use Retry globe, and select Offline
  Earth. Missing local tiles leave an explicitly labelled ellipsoid.
- Provider timeout/quota: inspect source status; retry manually after its cooldown.
  Do not repeatedly refresh or remove provider guards.
- Corrupted browser preferences: validated defaults/session fallback remain usable;
  Settings > Reset restores defaults deliberately. Different ports have separate
  browser settings. Inspect startup errors in the launcher window.

Services bind only to loopback, reject untrusted Host and cross-origin requests,
and do not enable CORS. This is an unauthenticated HTTP application for one local
user; it is not hardened for public hosting or hostile local software. Do not bind
it publicly, proxy it to the Internet or treat it as a multi-user service.

See `docs/NOTICES.md` for licensing and provider restrictions and
`docs/RELEASE-v0.1.0.md` for verification and limitations.
