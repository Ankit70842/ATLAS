# ATLAS v0.2.0 — Windows Local Preview

The current application has four layers: aircraft, satellites, earthquakes and
weather. Ships/Vessels are removed; AIS code remains isolated and disabled for
future use. Old AIS settings do not activate it. Step 21 has not started.

Step 21 adds camera-region aircraft selection: open Layers after navigation,
then use **Refresh Region**. Coverage is one four-by-four-degree box, not global.
The chosen region stays pinned during follow, polls every four minutes, and
honors a shared three-minute minimum and persistent local daily budget. New
regions can remain empty during cooldown; provider coverage may legitimately
contain zero observations. See [Step 21 review](STEP21-REVIEW.md).

Step 20 adds compact aircraft/satellite Follow controls, selected-only recorded
trails and SGP4 altitude orbits. Search loaded callsigns/ICAO24 and names/NORAD IDs.
Exit or manual camera movement restores navigation without resetting the view.
Follow reports old/unavailable data honestly; no flight routes or telemetry are
invented. See [tracking verification](STEP20-REVIEW.md).

Bing's terms restrict asset tracking. ATLAS uses EOX while aircraft or satellite
layers are enabled, including Demo. Disable both for saved HD exploration;
your DPAPI token and restricted packaged origin on port 8002 remain unchanged.
Offline uses local imagery. No credentials enter this ZIP.

Step 18 keeps NASA and Natural Earth fully local. Settings optionally selects EOX
Sentinel-2 2016 (historical satellite imagery; online, attributed, fair use).
Offline disables remote imagery and terrain while retaining the camera. The clean
ZIP has no ion token. Settings > Configure high-resolution imagery accepts your
own public read-only ion token, saved with Windows DPAPI outside the ZIP. It
loads again after refresh/restart without Node or rebuilding. See [protected local
setup and per-user preview ports](LOCAL-ION-CONFIG.md). Real building detail is verified in Zurich, Dallas and
Delhi; coverage and native detail vary elsewhere.

ATLAS displays a Cesium Earth with aircraft, calculated satellite predictions,
model weather and earthquakes, plus local search, Inspector, a shared
UTC timeline, regional summaries and bounded CSV/GeoJSON exports.

ATLAS v0.2.0 is a local preview, not an official monitoring, emergency warning or
production intelligence service. It does not provide real-time global coverage.

## Start and stop

1. Install **Windows x64 CPython 3.12** with its `py` launcher. Windows 11 is the
   target. This bundle is dependency-aware, not a self-contained executable.
2. Extract the entire ZIP to a writable folder. Run **Setup ATLAS.cmd** once.
   Setup creates `backend/.venv` and installs pinned bundled wheels without network
   access. It does not install Python or require administrator privileges.
3. Run **Start ATLAS.cmd**. Your default browser opens after the server is ready at
   `http://127.0.0.1:8001` by default (or the per-user `preview.json` port).
   This user uses 8002 to preserve the existing token-origin restriction. Keep that window open; **Ctrl+C** stops the server.
   No Node installation or second terminal is needed at runtime.

Windows **Ctrl+Break** is also supported. If the shell asks “Terminate batch job?”,
answer Y after the server has shut down. The browser tab can then be closed.

If Python is installed without `py`, set the shell variable `ATLAS_PYTHON` to its
absolute `python.exe` path before setup. Only Windows x64 CPython 3.12 is accepted.

The launcher runs Uvicorn in its foreground process, without reload or child server
processes. A second launch reopens an identified existing preview. It never kills
an unrelated application. To use another port, run `"Start ATLAS.cmd" --port 8002`.
`--no-browser` suppresses browser opening. Closing the browser does not stop ATLAS.

## Live, Demo, Offline and configuration

Default startup chooses **Live** in the top toolbar's **Data** selector and loads
keyless regional aircraft, CelesTrak satellite predictions and USGS earthquakes
automatically. Camera weather requires the existing non-commercial-use confirmation.
Provider failures show errors/stale data and never silently substitute fixtures.

Choose **Demo** to load explicitly synthetic fixtures with no external provider
requests, including without Internet. Choose **Offline** for retained local actual
data, local satellite calculations and bundled Blue Marble / Natural Earth imagery. Local HTTP still
serves the application. Actual observations/weather are process-local, so Offline
after restart may be empty. Use **Synthetic timeline demo** for the bounded shared
historical scenario. Coordinate, bookmark and available-intelligence search work
locally. Timeline **Live/current** chooses time, independently of the data mode.

The compact rail opens Layers, Search, Timeline, Analytics, Bookmarks and Settings.
On mobile use the navigation menu. Timeline controls expands history/demo loading.
Inspector opens on selection. Change basemap uses Settings without moving the camera.

Mode/layer preferences persist per browser origin/port. NASA Blue Marble is a bundled
static composite, not current aerial coverage. Natural Earth fallback is coarse
(levels 0-2). Optional OpenStreetMap is a street map and discloses viewed areas to
its operator. Online imagery is not bundled or downloadable. Offline mode forces
local imagery even if an online basemap was saved. No Esri/Google imagery was added.

[docs/LIVE-DATA.md](LIVE-DATA.md) explains provider access, quotas, limitations and
secure shell configuration. The launcher does not load `.env` files. `--live` is
accepted for backward compatibility; the selector now controls data modes. Restart
after changing server credentials. Release builds contain no ion token or private
configuration. Never put private credentials in `VITE_*` variables or frontend code.

## Data and export limits

UTC occurrence, observation, retrieval, model validity and satellite prediction
times have different meanings. History/caches are process-local and non-durable;
shutdown loses retained observations. CelesTrak's on-disk cooldown is an exception
and must not be deleted to bypass quotas. Historical gaps remain missing. Satellite
positions are SGP4 visualization predictions, not precise tracking. Weather is a
model, not a station observation. Regional summaries describe available samples,
not complete coverage or risk. USGS revisions cannot reconstruct earlier reporting.

Exports are limited to approved synthetic fixtures and USGS events, at most 1000
records / 2 MiB. Restricted mixed sets fail closed. Real aircraft, orbital
and weather exports remain disabled. CSV formula protection and coordinate/time
validation do not replace independent review of exported data.

## Troubleshooting and security

- Missing Python/dependencies: run setup with Windows x64 CPython 3.12 installed.
- Setup `ensurepip` failure in a deeply nested folder: this Windows installation
  may enforce the legacy path-length limit. Extract to a short writable location
  (for example a short folder under your user profile), then rerun setup. Spaces
  are supported; excessive total path length is a separate limitation. ATLAS does
  not change system-wide long-path settings.
- Missing requirements/wheelhouse: re-extract the complete corrected ZIP into a
  fresh writable folder, then run its Setup ATLAS.cmd. The bundled filename is
  `backend\requirements-preview.txt`; `backend\requirements-preview\.txt` is a
  different, invalid path. Setup checks the requirements/wheels before creating
  the venv and uses quoted absolute paths derived from the script location.
  Both launchers can be called from an unrelated working directory. The venv
  interpreter is generated during setup, rather than shipped inside the ZIP.
- Port occupied: close your earlier ATLAS window or choose another port. No other
  processes are stopped. A live server already running is reused regardless of the
  second launch's shell configuration; stop it first to change server credentials.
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
`docs/RELEASE-v0.2.0.md` for verification and limitations.


## Optional global reference layers

Open Layers → Global intelligence layers for bundled airports/ports, public NPS
viewer links and opt-in NASA natural events. Setup requires no new keys or network
download. Catalogs are dated references; hazards are approximate metadata with
15-minute shared request backoff and memory-only offline retention. See
[usage, sources and limitations](GLOBAL-LAYERS.md).


## Step 23 exploration

Use Global search for places, coordinates, airport codes, ports and loaded
intelligence. Select a place for nearby source-linked information in the Inspector;
select a reference to inspect it. Infrastructure clusters by zoom; click a cluster
to zoom in. Use Return to regional overview to exit follow and revisit the region.
Layers groups Live intelligence, Infrastructure, World events and Observation.
Camera viewers open externally; availability is unverified. See
[Step 23 verification and limitations](STEP23-REVIEW.md). The ZIP's source-state
manifest explicitly discloses preserved uncommitted library work. Prefer a short
Windows extraction path. Existing setup/start/port and protected-token behavior remain.
