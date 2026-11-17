# ATLAS

## v0.2.0 Windows Local Preview (Step 20)

Select an aircraft or satellite, then use **Follow** in the compact Inspector.
Above, behind-ground-track (when reliable), zoom, Exit Follow and overview share
the existing camera. Manual camera gestures cancel follow without resetting it.
Search loaded callsigns/ICAO24 or names/NORAD IDs using Global search's Intelligence
scope. Selected-only recorded aircraft trails and SGP4 altitude orbits are optional.
Freshness and provenance remain explicit; no flight routes or telemetry are invented.

**Tracking uses a permitted basemap.** While aircraft, satellite or ship layers are
enabled, a saved ion/Bing preference uses EOX instead because Bing terms restrict
asset tracking. Disable all three mobile layers for HD map exploration; your saved
preference and DPAPI credential remain intact. Offline retains local imagery.
See [tracking verification and limitations](docs/STEP20-REVIEW.md).

### Previous Step 19 delivery

Step 19 enables optional **Bing Maps Aerial through Cesium ion** using your own
public read-only token saved with Windows per-user DPAPI protection in Settings.
Matched real ATLAS images
show substantially sharper buildings and roads in Zurich, Dallas and Delhi.
Resolution/vintage vary; worldwide uniform building detail is not claimed.
Existing global/offline imagery, minimalist UI and camera are preserved, including
close-camera switching. No token enters Git, browser storage or the Windows ZIP.
See the [Step 19 imagery comparison](docs/STEP19-REVIEW.md) and
[current persistent Windows configuration](docs/LOCAL-ION-CONFIG.md).

### Previous Step 18 delivery

Step 18 adds optional **EOX Sentinel-2 2016 satellite imagery** (CC BY 4.0,
fair-use service), optional token-based **Cesium World Terrain**, and quieter
camera navigation without hover picking during drags. Search frames locations at
30 km. NASA and Natural Earth remain bundled; Offline removes online imagery and
terrain. Esri remains deferred pending suitable authorization. No 3D buildings or
authenticated ion success is claimed. See the [Step 18 review](docs/STEP18-REVIEW.md)
for actual before/after imagery, measured performance, account setup and limits.

The production local preview is built with
`backend\.venv\Scripts\python.exe scripts/package-preview.py` and written to
`dist/ATLAS-v0.2.0-Windows-Local-Preview.zip`. Extract it, install Windows x64
CPython 3.12, run **Setup ATLAS.cmd** once (bundled wheels, no network download),
then **Start ATLAS.cmd**. Node 22.17+ is needed only to build, not to run the ZIP.
FastAPI serves the built frontend, Cesium assets and APIs together on loopback
`127.0.0.1:8001`; no Vite server or second terminal is needed. Default startup selects Live data with automatic keyless aircraft, satellite
and earthquake loading, and locally bundled imagery. Stop with Ctrl+C (or Ctrl+Break)
in the launcher window. `--port 8002`, `--no-browser` and legacy `--live` compatibility are supported; modes are now selected in the UI. No private configuration is bundled.

Setup and startup resolve quoted paths from their own extracted location, even
when invoked from another working directory. Use the complete ZIP extraction;
the requirements filename is `backend\requirements-preview.txt` (no separator
before `.txt`). Missing setup files now produce an explicit extraction error.

ATLAS v0.2.0 is a local preview, not an official monitoring, emergency warning or
production intelligence service. It does not provide real-time global coverage.
It is dependency-aware, not a self-contained desktop app. **Public redistribution
needs an owner decision on the absent project license.** Nothing is published.

See the [quick-start and troubleshooting](docs/LOCAL-PREVIEW.md),
[release notes and verified limits](docs/RELEASE-v0.2.0.md),
[security/performance review](docs/STEP15-REVIEW.md) and
[provider/licensing notices](docs/NOTICES.md). Existing detailed provider setup
below describes legacy APIs; [Live data](docs/LIVE-DATA.md) documents the current UI and per-request modes; `.env` is not a backend config loader.

ATLAS is a global intelligence and geospatial monitoring platform in development.
Steps 1–4 establish the engineering foundation, responsive dashboard and real
interactive CesiumJS Earth. Geographic search and a backend intelligence feed foundation are implemented;
Step 7 adds an opt-in OpenSky aircraft adapter and explicitly synthetic aircraft demonstration layer.
Step 8 adds bounded CelesTrak orbital elements and calculated SGP4 satellite predictions.
Step 9 adds optional AISHub vessel observations and bounded historical trails with a synthetic demo.
Step 10 adds optional Open-Meteo model-current weather and bounded regional temperature samples.
Step 11 adds optional USGS earthquake catalog events, filters and Cesium clustering.
Step 12 adds a shared UTC timeline for retained observations, occurrence windows and selected-time SGP4 predictions.
Step 13 adds local cross-layer search, region investigation and bounded CSV/GeoJSON exports.
Step 14 adds opt-in detailed map imagery, offline fallback and globe/layer polish.
AI, databases and authentication remain future work. The default globe uses locally served imagery;
the existing FastAPI endpoint reports backend health separately.

## Live data and modes (Step 16)

The top toolbar **Data** selector chooses Live, Demo or Offline, independently of
UTC timeline Live/current. Aircraft, satellites, earthquakes and camera weather
start automatically; ships remain off until configured. Mode and layer switches
persist per browser origin. Failed Live providers never silently substitute fixtures.
A valid empty response is LIVE with zero objects. Offline forces local imagery and
uses retained local data; Demo uses separate explicitly synthetic fixtures.

- Keyless: regional adsb.lol aircraft (OpenSky first when authorized/configured),
  CelesTrak Stations predictions and USGS past-24-hour earthquakes.
- Weather: Open-Meteo needs the existing non-commercial-use confirmation in the
  backend shell. Camera updates are debounced and cached; manual locations remain.
- Ships: configure `ATLAS_AISSTREAM_API_KEY` server-side, or retain authorized
  AISHub configuration. Without configuration the UI states **API key required**.
- See [provider access, rates, provenance and secure setup](docs/LIVE-DATA.md).
  Esri imagery was reviewed and deferred pending suitable authorization.

[Verified live globe](docs/screenshots/step16-live-globe.png) ·
[Live layer manager](docs/screenshots/step16-live-layers.png)

Earlier numbered provider sections below retain their original development
context and legacy environment/API contracts. The mode-aware UI overrides legacy
`off`/`demo` provider choices for its separate Live/Demo caches; original API calls
without the mode header retain their behavior. Step 16 automatic loading supersedes
those sections' manual-only UI descriptions. No backend `.env` loader was added.

## Current interface (Step 17)

The globe fills the workspace behind a compact floating navigation rail, search
bar and camera controls. Automatic navigation now uses the rail at every desktop
width; explicit Expanded/Compact preferences still work. Earth fits the shorter
viewport dimension at Home (8 E, 47 N, 12,500 km). Panels never resize the canvas.

- Layers opens a floating five-layer manager on desktop and a modal sheet on small
  screens. Switches, counts, truthful source status and UTC updates stay visible;
  advanced filters and object lists are under a disclosure.
- Inspector starts collapsed. Selecting a marker opens floating details on desktop
  or a modal sheet on mobile. Aircraft key metrics precede identity/provenance.
- Timeline is a slim bottom strip with UTC, time/data context and expandable history
  controls. Retained-history mode exposes play/pause, scrub and speed directly.
- Search supports Ctrl+K / Command+K, coordinates, available intelligence, recents,
  fly-to and bookmarks. Analytics opens the existing regional investigation/export
  tools. Activity remains an honest empty informational view.
- Settings preserves basemap, navigation, density and reduced-motion preferences.
  Native small-screen dialogs retain focus trapping, Escape and focus restoration;
  the desktop layer panel allows interaction with the globe while open.
- Fresh consecutive aircraft observations can visually settle over 650 ms, with
  a 60-second gap limit and distance guard. No extrapolation or historical tweening.
  Directional aircraft/vessel markers, satellite predictions/tracks, quake clustering
  and adjustable weather overlays retain their existing data semantics.
- Live/Demo/Offline, source attribution, export restrictions, optional providers and
  Windows launchers remain. No live data is replaced by demo data on failure.

[Before](docs/screenshots/step17-before.png) ·
[Desktop](docs/screenshots/step17-desktop.png) ·
[Layers](docs/screenshots/step17-layers.png) ·
[Mobile](docs/screenshots/step17-390.png) ·
[Step 17 architecture, imagery review and verification](docs/STEP17-REVIEW.md).

## Interactive Earth (Step 4)

The official **CesiumJS 1.147.0** package is lazy-loaded behind `GlobeViewer`.
No React wrapper is used. `npm run dev` and `npm run build` automatically prepare
version-matched `Assets`, `Workers`, `ThirdParty` and `Widgets` under ignored
`frontend/public/cesium`. Vite serves these locally and copies them into the build.
The package's license/third-party notices are copied alongside them. Keep all of
`dist/cesium` when deploying; root-path hosting is the supported configuration.

The default basemap is bundled **NASA Blue Marble**, a static 2048x1024 composite,
with NASA/Goddard SVS and NASA Earth Observatory credit. It is public domain
under [NASA SVS usage terms](https://svs.gsfc.nasa.gov/help/); see
[the source and image credits](https://svs.gsfc.nasa.gov/2915/). It is coarse at
street scales, never current imagery or photorealistic buildings. No remote requests
are needed. Settings can select the preserved **Natural Earth II** fallback (levels
0–2), using an ellipsoid surface. It provides a recognizable reference Earth,
not street-level imagery, elevation terrain, photorealistic buildings or live data.
[Natural Earth's published terms](https://www.naturalearthdata.com/about/terms-of-use/)
place its raster/vector data in the public domain and permit redistribution.
The viewport retains Cesium's credits and displays “Made with Natural Earth.”
No external tile service, token, account or paid credential is needed by default.

Optional Bing Maps Aerial (ion asset 2) uses a **Windows-protected per-user token**.
Settings > Configure high-resolution imagery saves or removes it; refreshes and
ATLAS restarts restore the saved setting without token entry. Development can
migrate `.tools/step19-ion-token.txt` once, verifying the encrypted save before
removing the plaintext file. The packaged app uses the same user-specific storage
outside the ZIP. The original token is never returned by an API or stored in the
browser; provider-issued tile credentials stay in browser memory. Existing map
preferences and Offline behavior remain independent. [Current protected setup,
restricted origins and per-user preview port](docs/LOCAL-ION-CONFIG.md) apply.
`VITE_CESIUM_ION_TOKEN` remains unused. [Verified imagery comparisons and limits](docs/STEP19-REVIEW.md)
remain available; detail/vintage vary and there are no 3D buildings.

| Control | Behavior |
| --- | --- |
| Left drag / one-finger drag | Rotate or pan around Earth |
| Mouse wheel / pinch where supported | Zoom |
| Ctrl + drag / middle drag | Tilt and change orientation |
| Zoom in / out buttons | Brief 0.28-second flights; bounded zoom, 1.5 km to 60,000 km camera limits |
| Home view | Deterministic 8° E, 47° N, 12,500 km altitude, north-up |
| Reset view over current location | Global altitude and down-facing orientation over the picked center |
| North-up orientation | Preserve camera position/altitude/pitch and orient north |

Home/reset/orientation transitions take at most 0.55 seconds and become immediate
under system or workspace reduced motion. New commands cancel previous flights.
Panel resizing, preference changes and switching sections preserve the viewer and camera.

`CURSOR` reports actual ray/ellipsoid intersection coordinates to two decimal places;
space or pointer exit shows unavailable values. `CAM ALT` is actual camera altitude,
using metres/kilometres. Updates are throttled to at most five per second and only
the status subscriber rerenders. No aircraft, event positions or telemetry are invented.

Request-render mode avoids unnecessary scene rendering; browser-recommended CSS
pixel resolution, no animated clock, simple atmosphere and a paused background-tab
render loop limit overhead. Observers, events, input handlers, requests and timers
are removed on teardown. Strict Mode and late initialization are covered by tests.

Slow imagery gets feedback after twelve seconds; startup aborts after fifteen.
Missing assets, WebGL failure or context loss remain contained to the viewport,
with a manual retry. Missing imagery leaves a labelled plain ellipsoid and usable
camera controls. An initialization retry never retries continuously on its own.

## Globe imagery and visual quality (Step 14)

**Settings > Globe basemap** persists the explicit choice in this browser. Older
preferences and Reset default to offline. The source badge reports loading/fallback
separately from renderer health. Switching preserves camera, filters and timeline.

| Mode | Access, detail and terms |
| --- | --- |
| NASA Blue Marble | Bundled public-domain static 2048x1024 composite. Default; coarse when zoomed in. NASA/Goddard SVS and Earth Observatory credit. |
| Offline Earth / Natural Earth | Bundled public-domain reference imagery, levels 0–2. No remote tile requests; coarse at close zoom. Existing attribution retained. |
| Online map / OpenStreetMap | Detailed street map, **not satellite imagery**. Official HTTPS XYZ endpoint through Cesium's supported OSM provider, up to level 19. Visible credit links to [OSM licensing](https://www.openstreetmap.org/copyright): ODbL data; tile-service usage policy also applies. |
| Online aerial / Cesium ion | Existing documented ion AERIAL asset. Requires a browser-public restricted read-only token, applicable account/content terms and quotas. Provider credit chain retained. Authenticated imagery has not been verified. |

OSM's community service is an **opt-in, best-effort development/reference option**,
not unlimited production infrastructure. Follow its official
[tile policy](https://operations.osmfoundation.org/policies/tiles/): normal interactive
viewing, visible attribution, valid browser Referer/User-Agent and browser-managed
HTTP caching. No bulk retrieval, offline map downloads, tile archive, proxy,
cache-busting or prefetch feature is added; Cesium ancestor/sibling preloading is
disabled. Do not deploy headers that suppress Referer or bypass caching. Publish
operator contact information before public deployment. Larger deployments need a
separately assessed licensed provider or self-hosting. Set
`VITE_ATLAS_OSM_ENABLED=false` in root `.env`, then restart/rebuild, to disable OSM.
The endpoint is deliberately fixed to the documented official source; replacing it
requires reviewing URL, terms and credits. Viewed areas are disclosed to OSMF;
its [privacy policy](https://osmfoundation.org/wiki/Privacy_Policy) applies.

Natural Earth stays underneath online layers, including Mercator polar caps. Initial
loading has a 12-second deadline. Tile errors or browser disconnect remove the
active online layer and disable retries; already in-flight requests may finish.
It never silently reconnects to a failed source. Choose Offline Earth, then an
online mode to retry. A new page session tries the saved choice once. Offline mode
makes no remote tile requests; ATLAS still needs to be served locally and is not
an installable offline web app. Missing local assets leave a labelled ellipsoid
and usable camera; repair assets and Retry globe. Successful switches reuse layers
and providers within the viewer; handlers, timers and owned layers clean up.

Terrain remains an **ellipsoid without elevation**. The bounded assessment found
[Cesium World Terrain](https://cesium.com/learn/cesiumjs-learn/cesiumjs-terrain/)
requires ion access and applicable
[content terms](https://cesium.com/learn/ion/content-usage-and-attribution-guide/).
No suitable unrestricted source was established. No terrain switch, elevation
requests or buildings are added; marker altitude semantics remain intact. No
unrestricted high-resolution satellite source is claimed or undocumented endpoint used.

Native atmosphere, a quiet background and unshadowed imagery preserve readability
without added post-processing. Aircraft/satellites/vessels gain distance scaling and
selected-only contrast-backed labels. Selected earthquakes gain white outlines;
weather samples gain explicit center marks. Existing magnitude scales, clustering,
filters and weather opacity remain. Intelligence focus avoids duplicate geographic
pins; geographic search/bookmarks retain pins. Source, freshness and scale details
remain in expandable keyboard-accessible earthquake/weather legends in one stack.
Zoom buttons use brief native flights, immediate under reduced motion. Other
camera controls, object/region focus and timeline camera preservation remain.

No dependencies or backend changes. Request-render mode, visibility pause, stable
viewer lifecycle and marker reuse remain. Multi-layer browser checks are described
in PROGRESS.md; no GPU/FPS or heap benchmark is claimed. Private credentials must
never be placed in `VITE_*` values.

## Stack and prerequisites

- Windows 11, Git, Node.js **22 LTS, 22.17+**, and npm (required by Cesium 1.147).
- Standard Windows **CPython 3.12** (the verified Python version). Do not use
  MSYS/MinGW Python for this project. CI uses Node 22 and Python 3.12 on Ubuntu.
- React 19, TypeScript 5.9 (strict), Vite 7 and Vitest.
- FastAPI, Uvicorn, pytest, Ruff; ESLint and Prettier for the frontend.

Use PowerShell commands below from the repository root unless stated otherwise.
`npm.cmd` avoids PowerShell's `npm.ps1` execution-policy issue. No administrator
access, virtual-environment activation or execution-policy changes are needed.

## Install

```powershell
npm.cmd --prefix frontend ci
py -3.12 -m venv backend/.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements-lock.txt -r backend/requirements-dev.txt
```

If the Python launcher is unavailable, use `python -m venv backend/.venv` only
after confirming `python` is standard Windows CPython 3.12. Reuse an existing
Windows `.venv`; do not recreate it on each launch. The repository does not require
machine-specific interpreter paths. The ignored `.tools` directory on the original
development machine contains its Step 1 local Python bootstrap.

`package-lock.json` locks frontend dependencies. Backend `requirements.txt`
declares runtime pins; `requirements-dev.txt` adds development pins;
`requirements-lock.txt` pins the complete tested development environment. Install
both lock and dev files as shown so inconsistent pins fail rather than drift.
After intentional backend dependency changes, regenerate the lock with
`python -m pip freeze` using the project's development venv and rerun checks.

## Windows startup

Open two terminals:

```powershell
# Terminal 1
.\scripts\frontend-dev.cmd
```

```powershell
# Terminal 2
.\scripts\backend-dev.cmd
```

The launchers change to the correct directories, reuse installed dependencies,
report missing prerequisites and preserve exit codes. Absolute launcher paths also
work from another directory, including when the project path contains spaces.
Stop servers with Ctrl+C before reinstalling dependencies on Windows.

| Service | Default address |
| --- | --- |
| Frontend | http://127.0.0.1:5173 |
| Backend health | http://127.0.0.1:8001/health |
| API documentation | http://127.0.0.1:8001/docs |
| Development proxy health | http://127.0.0.1:5173/api/health |

`GET /health` returns HTTP 200 and `{"status":"ok"}`. It checks application process
health only. Frontend availability, backend health and feed availability are separate.
Both development servers bind to loopback. There is no permissive CORS middleware.

Manual equivalents (each in a separate terminal):

```powershell
cd frontend
npm.cmd run dev
```

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.dev
# Or use Uvicorn directly; this bypasses app.dev's environment/port parser:
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8001
```

## Environment configuration

No settings or credentials are required. Defaults work without `.env`.

| Setting | Default | How it is read |
| --- | --- | --- |
| `ATLAS_BACKEND_PORT` | `8001` | Shell environment, by `app.dev` |
| `ATLAS_API_TARGET` | `http://127.0.0.1:8001` | Root `.env` or shell environment, by Vite |
| protected ion token (Settings) | not configured / local imagery | Public read-only token in Windows DPAPI user storage; no build-time or browser-stored token |
| `OPENCAGE_API_KEY` | blank / place search unconfigured | Optional private backend shell environment variable |

The backend intentionally does **not** load `.env`. Port precedence is CLI `--port`,
then shell variable, then default. Invalid values fail clearly; valid ports are
integers from 1 to 65535. Use `--no-reload` for a single-process development run.

```powershell
$env:ATLAS_BACKEND_PORT = '8101'
.\scripts\backend-dev.cmd
# CLI can override the variable:
.\scripts\backend-dev.cmd --port 8201 --no-reload
```

For a changed backend port, set the matching proxy target in the frontend terminal:

```powershell
$env:ATLAS_API_TARGET = 'http://127.0.0.1:8101'
.\scripts\frontend-dev.cmd
```

Alternatively copy `.env.example` to root `.env` and edit `ATLAS_API_TARGET` there.
Restart Vite after configuration changes. Shell variables take precedence over
the env file. The target must be an HTTP(S) origin without credentials, a path,
query or fragment. The Vite development proxy forwards `/api/health` to `/health`;
the health client uses `/api/health`. It is not a production proxy:
production routing will be configured when deployment is in scope. No production
URLs are hardcoded. Production hosting must route `/api` to the backend; without
that routing the dashboard reports disconnected and remains usable.

`.env` files are ignored. Never commit real credentials or put secrets in `VITE_*`
variables, which are public browser values. To clear a shell override use
`Remove-Item Env:ATLAS_BACKEND_PORT` or `Remove-Item Env:ATLAS_API_TARGET`.

## Geographic search (Step 5)

Open search with the toolbar or `Ctrl+K` / `?K`. Enter decimal latitude and
longitude separated by a comma (for example `18.5204, 73.8567`) and submit;
choose the result to fly to it and place a labelled marker. Coordinates are
validated against latitude ?90 and longitude ?180. Reduced motion makes the
transition immediate. Save the selection and revisit or remove it in Bookmarks.
Recent successful selections and saved locations persist in this browser's local
storage; recent history can be cleared. If storage is unavailable, changes only
last for the current session.

Coordinates, camera navigation, recents and bookmarks require no key, backend or
internet once the application and Cesium assets have loaded. Uncached imagery tiles
may be unavailable offline; this does not prevent coordinate navigation.

For optional **development/testing only** place-name search, obtain a free
[OpenCage API key](https://opencagedata.com/) and set it in the backend terminal
before starting the server:

```powershell
$env:OPENCAGE_API_KEY = 'your_private_key'
.\scripts\backend-dev.cmd
```

The backend reads its shell environment, not the root `.env`; never put this key
in a `VITE_*` variable or commit it. Submit place names explicitly; no autocomplete
requests are made. Without a key, place-name search explains that it is unconfigured.
The OpenCage trial is for testing, not a production geocoding service. It permits
2,500 requests per day and one request per second; the adapter spaces requests,
limits a single running process to 2,500 upstream requests per UTC day and keeps
up to 128 results for one hour in memory. OpenCage remains authoritative for
account-wide quota: local counters reset on restart and do not coordinate multiple
workers, instances or other uses of the same key. Use one development server and
monitor the provider account. The interface credits OpenCage and OpenStreetMap.
A separately evaluated production provider and deployment-wide quota controls
are needed before production use. No live OpenCage request has been verified here.

## Quality checks, tests and build

Frontend, from the repository root:

```powershell
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run format:check
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
# Apply formatting when needed:
npm.cmd --prefix frontend run format
```

Backend, from `backend`:

```powershell
cd backend
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m pip check
# Apply formatting / organize imports when needed:
.\.venv\Scripts\python.exe -m ruff format .
.\.venv\Scripts\python.exe -m ruff check --select I --fix .
```

Backend tests also run from the root using
`.\backend\.venv\Scripts\python.exe -m pytest backend`. Frontend tests exercise
the React page through server rendering and jsdom, including navigation, dialogs,
settings, storage failures, health failures/timeouts/cancellation and configuration.
The original rendering/contract tests remain, with page assertions updated for the
dashboard's content. Backend tests cover HTTP contracts and port parsing.
Tests require no running servers, secrets, external APIs or network access.

The production build typechecks and writes `frontend/dist`. Run
`npm.cmd --prefix frontend run preview` for a local preview at port 4173.
Preview is not a production deployment or development API proxy.

The automated suites cover frontend and backend behavior without provider credentials. Unit tests mock network
requests and provide jsdom's missing browser primitives; they do not establish real
browser focus or layout correctness. Chromium/Playwright visual and keyboard checks
were performed separately at 1920, 1440, 1366, 1024, 768 and 390px, including real
Cesium camera interactions. Step 4 axe checks found no violations in seven globe/
overlay views. This is not a claim of complete accessibility
compliance or cross-browser coverage. See PROGRESS.md for exact scope and results.

ESLint checks TypeScript, React, Hooks and Refresh. Prettier owns formatting;
`eslint-config-prettier` disables conflicting lint rules. Ruff checks errors,
imports and basic Python quality. No warning filters hide upstream warnings.

## CI

`.github/workflows/ci.yml` runs on future pushes and pull requests. Independent
Ubuntu jobs install locked dependencies and execute the checks above. Actions use
read-only repository permissions, disabled persisted Git credentials, dependency
caches and ten-minute job limits. No API credentials or paid services are needed.
The workflow was checked locally with actionlint; it has **not run on GitHub**.
No remote has been configured and nothing has been pushed.

## Troubleshooting and current limitations

- **Port in use:** do not kill unrelated processes. Port 8000 is intentionally
  avoided. If 8001 is occupied, choose a free port through `--port` or the shell
  variable and update the proxy target. Verification used 8002 because 8001 was
  occupied too. Frontend port conflicts fail explicitly; an override is available
  through `frontend-dev.cmd --port 5174`.
- **Missing Python/dependencies:** follow the install commands. MSYS Python is
  incompatible with Pydantic's Windows wheels; use standard CPython.
- **Locked esbuild executable:** stop Vite before `npm ci` on Windows.
- **Globe unavailable:** enable browser graphics acceleration and WebGL2, update GPU
  drivers and close graphics-heavy tabs. Retry once the cause is resolved. Other
  dashboard panels remain usable without the globe.
- **Missing workers/imagery:** use `npm run dev` or `npm run build` so the pre-script
  copies Cesium assets. Directly invoking `vite` bypasses preparation. Production
  hosting must serve `/cesium/` as real files rather than its HTML fallback.
- **Coarse imagery:** the bundled reference basemap has only levels 0–2. Zooming
  closer does not create more detail. Optional ion imagery requires an appropriate
  public token/account, network access and provider authorization.
- **Build size warning:** Vite reports a large Cesium chunk (~4.24 MB, ~1.14 MB gzip).
  It is already dynamically separated from the shell; the warning is left visible.
  Asset directories add about 6.7 MiB to static output. No RTX-specific performance
  claim or GPU-memory benchmark is made.
- Use the actual checkout path when launching Vite. A synthetic directory-junction
  alias triggered an upstream optimizer error; a real path containing spaces passed.
- **ESLint install warning:** ESLint 9 is currently deprecated upstream, but
  `eslint-plugin-react` declares support only through version 9. Keep the compatible
  pair until the plugin supports ESLint 10, then upgrade together and rerun checks.
- **Backend test warnings:** Starlette's TestClient references AnyIO's deprecated
  `BlockingPortal` alias and warns about its future HTTPX-to-HTTPX2 migration.
  Both are upstream, non-blocking test warnings. No suppression or installed-library
  patch is used; revisit with a compatible Starlette/test-client dependency update.
- The TypeScript lint parser has a scoped `minimatch` 11 override to address
  GHSA-g3hv-75wg-m249. Lint and dependency checks pass. Remove the override once
  typescript-eslint itself depends on the patched major.

## Structure and development status

`frontend/src/App.tsx` orchestrates the shell. `src/components` owns the small SVG icon,
button, state-message and dialog primitives. `src/features` separates navigation,
viewport, inspector, search, layers and settings. `src/hooks` owns preferences,
responsive queries and health lifecycles; `src/lib` contains health contract and
preference validation logic. `src/app` owns the status bar and dashboard behavior tests.
Design tokens and responsive styling live in `src/styles.css`. `src/test` supplies
jsdom setup. `frontend/config` retains development proxy validation and tests.
`backend/app/api` owns routes; `main.py` assembles the app and `dev.py` runs local
development. `backend/tests` contains API and configuration tests. `scripts` owns
the Windows launchers; `.github/workflows` owns CI.

`src/features/globe` owns the lazily imported Cesium engine adapter, exported
lifecycle handle, camera planning and coordinate/store helpers. It is isolated from
navigation, inspector and future object models. No charting, global-state or UI
wrapper dependency was added. Data tracking layers are not implemented.
Search reports actual request and configuration states; no provider results are invented. Only the dark theme is supported.
Limited Chromium idle metrics and Intel UHD rendering were checked; this is not an
RTX 4050 or formal graphics benchmark. No screen-reader audit or Firefox/WebKit test
was performed. Browser QA tools are isolated under ignored `.tools` and are not
application dependencies or CI jobs. Existing CI runs all repository unit checks;
it has still not run remotely.

No empty future-feature modules or deployment infrastructure are introduced.
See [PROGRESS.md](PROGRESS.md) for actual verification results and remaining notes.
Step 5 adds coordinate navigation and an optional testing-only geocoding adapter.

## Intelligence foundation (Step 6)

No live tracking provider is configured or required by default. Open **Layers** for
aircraft controls and manual source checks. Step 7 adds the optional provider described
below. No tracking network calls occur at startup or during fixture refresh.

To enable the deterministic demo, set `$env:ATLAS_INTELLIGENCE_FIXTURE = 'true'`
in the backend terminal before starting the existing launcher. The backend reads
shell environment variables, not `.env`. `false` is the default; other values fail
configuration validation. Restart to change settings. The fixture's observation
time is fixed at 2026-01-01 UTC; a fresh ingestion never implies a recent real event.
The Layers panel labels fixture data and supports manual aircraft refresh. The fixture
contains four synthetic aircraft and the original synthetic weather record.

The Pydantic object contract contains `id`, `category` (aircraft, satellite,
maritime, seismic, weather), `name`, latitude/longitude, optional `altitude` in
metres, `observed_at`, `source`, optional `heading` in degrees and `speed` in m/s,
and bounded JSON `metadata`. Coordinates must be in range; +180 longitude becomes
-180. Numeric fields reject booleans, non-finite values and numeric strings.
Observation timestamps require a timezone and normalize to UTC. Ingestion time is
separate in snapshot `last_success_at`; object IDs are scoped by source/category.

| Endpoint | Contract |
| --- | --- |
| `GET /api/v1/intelligence/objects` | Snapshot; optional category and limit (1–1000, default 100); total is filtered count before limit |
| `GET /api/v1/intelligence/sources` | `{sources: [SourceStatus]}`; never fetches provider data |
| `POST /api/v1/intelligence/refresh` | Explicit bounded refresh of the server-configured provider only; no body/URL/provider input |

Snapshots include objects, source status, total, last_success_at, expires_at and
stale. Source status is unconfigured, not_refreshed, ready or error, with a demo
flag, safe error code and rejected-record count. A valid empty batch replaces the
snapshot; total provider failure or all-invalid batches retain the prior snapshot
and mark it stale. Partial batches keep valid records. Duplicate resolution chooses
the newest observation, then lexicographically largest canonical model JSON on ties.
No prior objects are merged into a new successful full snapshot. Freshness measures
ingestion age, not observation age; the UI reflects the last manual check.

Environment settings (`ATLAS_INTELLIGENCE_` prefix): TTL defaults to 60 seconds
(1–3600); TIMEOUT 5 seconds per attempt (0.01–30); INTERVAL 10 seconds (1–3600);
MAX_OBJECTS 500 (1–1000); RETRIES 1 (0–2). Each stored record is limited to 16 KiB,
metadata to 32 top-level entries. Invalid settings fail startup. Concurrent callers
share a completed refresh; subsequent calls during cooldown return 429 with
`{detail: string}`. Query validation uses FastAPI's standard 422 detail array.
Provider failures return a typed snapshot with source error; internal exception
messages are never returned. Authentication failures are never retried. Transient
failures use bounded exponential backoff; Retry-After above two seconds defers to
a cooldown (capped at 24 hours) instead of holding the request. Cancellation
propagates and releases the refresh lock. No periodic jobs or automatic retries
outside a requested cycle exist.

The async `Provider` protocol and `ProviderError` live in
`backend/app/intelligence/providers.py`; ingestion/cache logic is isolated in
`service.py`. A future adapter must bound its upstream response before parsing,
normalize records into the validated common model, use server-side credentials,
map safe structured errors (including transient/authentication and Retry-After),
and honor cancellation. Register it through server configuration, add mocked
contract tests and review provider licensing, authentication and deployment access
controls before exposing it. No arbitrary upstream URL can be submitted by clients.

Cache, lock and cooldown are per process, bounded and non-durable; restart clears
them and multiple workers do not share them. This is a development foundation,
not a distributed limiter or authenticated public ingestion service. The enabled
fixture refresh cannot reach external providers. Production hosting must route
`/api/v1/*` unchanged, while existing `/api/health` and `/api/geocode` map to backend
`/health` and `/geocode`; Vite development implements both conventions. The frontend
uses cancellable requests with a 25-second deadline and no polling. Large custom
backend timeout settings can outlast that UI deadline.

## Aircraft observations (Step 7)

**Demo:** set `$env:ATLAS_INTELLIGENCE_FIXTURE = 'true'` before starting the backend.
Open Layers, enable **Show aircraft layer**, then **Refresh aircraft**. No credentials
are needed. Fixtures have fixed January 2026 observations, always labelled DEMO and
stale, including airborne, ground and unknown-field examples. Demo and OpenSky cannot
be enabled together. Default configuration remains an honest unconfigured empty state.

**Provider decision:** [OpenSky REST documentation](https://openskynetwork.github.io/opensky-api/rest.html)
offers documented bounded ADS-B state-vector queries and OAuth2. Its
[current terms](https://opensky-network.org/about/terms-of-use) require written licensing
for operational API use and impose disclosure/redistribution restrictions. Obtain an
agreement covering your actual display and users before enabling live access; an API
account alone is insufficient. [ADS-B Exchange](https://www.adsbexchange.com/data-products/)
is another documented option, but commercial licensing is also required and was not
selected. ATLAS makes no claim of unrestricted public redistribution rights.

Live configuration is **backend shell only**, not frontend `VITE_*` or an automatic
`.env` loader. After obtaining suitable permission and an OpenSky OAuth client:

```powershell
$env:ATLAS_INTELLIGENCE_FIXTURE = 'false'
$env:ATLAS_OPENSKY_ENABLED = 'true'
$env:ATLAS_OPENSKY_LICENSE_CONFIRMED = 'true'
$env:ATLAS_OPENSKY_CLIENT_ID = '<your client ID>'
$env:ATLAS_OPENSKY_CLIENT_SECRET = '<your client secret>'
$env:ATLAS_OPENSKY_BBOX = '{"south":45.0,"west":6.0,"north":48.0,"east":10.0}'
$env:ATLAS_OPENSKY_DAILY_CREDITS = '100'
```

Restart the backend. Missing required configuration fails startup without issuing
requests. OpenSky's current standard allowance is 4,000 daily state credits; feeder
and licensed tiers differ. A query up to 25 square degrees costs one credit. ATLAS
deliberately limits the configured area to 25 square degrees and each span to 10°;
it never requests global data. A west bound greater than east crosses the antimeridian
and is split into two bounded requests, costing two credits. The local daily ceiling
defaults to 100 (configurable 1–4000), counts failed data attempts, resets at UTC midnight
and is **per process**. It does not account for other clients or survive restart;
provider quota enforcement remains authoritative. Keep one worker and no public proxy.

Live refresh is local-only, rejects cross-site browser requests, enforces at least
60 seconds between cycles and does not retry within a cycle. Manual retry after
cooldown is explicit. Provider 429/Retry-After becomes a bounded cooldown, including
OpenSky's `X-Rate-Limit-Retry-After-Seconds`. Timeouts, capped response sizes, invalid
batches and safe structured error codes preserve the previous snapshot. OAuth tokens
are retained only server-side until near expiry; authentication failure invalidates
the token for the next manual cycle. `httpx`, already pinned in the lockfile for tests,
is now an explicit runtime dependency for cancellable asynchronous HTTP.

The configured coverage box is shown in Layers. Camera movement never triggers an
upstream request. **Check aircraft status** reads only the existing cache; **Refresh
aircraft** requests the configured provider. Automatic refresh is off (no network
polling). Disabling the layer cancels the browser request and removes all its entities.
A server refresh already accepted may finish within its bounded timeout. Production
authentication and shared quotas remain outside this local milestone: do not expose
the API or Vite proxy publicly. A public deployment requires an authenticated gateway,
provider-approved access/disclosure policy and shared quota enforcement.

Aircraft use source-scoped stable ICAO24 identities, never callsigns as identifiers.
Optional typed `aircraft` details preserve callsign, registration/type (unavailable
from this endpoint), ICAO-origin country, ground status, barometric/geometric altitude
in metres and vertical rate in m/s. Common `speed` is ground speed in m/s; `heading`
is true track in degrees clockwise from north. Coordinates are validated and UTC
`observed_at` uses **position time**, never radio contact or ingestion time.
Invalid rows are rejected individually, duplicates keep the newest report and a
successful snapshot replaces disappeared aircraft immediately. Coverage depends on
receiver reception and can be delayed or incomplete; this is not navigation-grade
or guaranteed real-time information. No route, airline, registration or aircraft type
is inferred from a callsign.

Reusable lightweight Cesium billboards use track orientation, a diamond for unknown
heading, yellow selection and orange stale observations. Rendering uses geometric
altitude, falling back to barometric altitude, then the ellipsoid for unknown height;
these fallbacks are display approximations, not measured terrain-relative heights.
Markers receive no animation or per-object labels. Click a marker (including beneath
an overlapping location marker) or use the keyboard-accessible first-30 aircraft list
to open the existing Inspector. List selection also navigates the camera. Inspector
details update by identity and distinguish filtered, missing and expired observations.

Callsign substring, minimum/maximum altitude in metres, and airborne/on-ground filters
run locally. Unknown values are excluded only when the corresponding filter needs
them. Invalid altitude ranges show an error and no results. Counts describe visible
and retained aircraft, excluding other categories. Snapshot freshness is ingestion age;
observation freshness uses position age independently: over 60 seconds is stale and
live observations over five minutes are removed, checked every 15 seconds while enabled.
Fixed demo observations stay visible and stale for inspection. No extrapolated motion
or invented observations are supplied.

Live access has not been verified with credentials or a written provider agreement.
Adapter tests mock HTTP; real-browser checks use only the explicitly synthetic fixture.

## Satellite predictions (Step 8)

`ATLAS_SATELLITE_MODE=off` (default), `demo` or `celestrak` selects an independent
satellite provider using the Step 6 provider, normalized object, source-status and
ingestion contracts. Aircraft configuration and APIs remain independent.
`ATLAS_SATELLITE_LIMIT=50` bounds retained elements (1–100). Restart the backend
after configuration changes. No credentials, arbitrary URLs or startup downloads.
Enable Satellites in Layers; **Refresh orbital elements** explicitly retrieves data.

The only live catalog in this milestone is CelesTrak's **stations group**, bounded
by the configured limit and sorted by NORAD ID. Membership means Stations, not
operational status; ATLAS does not infer missions or claim global catalog coverage.
Malformed records are rejected; duplicate IDs retain the newest epoch. Calculated
counts exclude invalid, decayed and expired predictions. Unavailable metadata stays
unavailable. Search by name or NORAD ID and category filters run locally. Magenta
points distinguish satellites from aircraft; selection turns them yellow. Sidebar
Satellites opens existing layer controls. The existing Inspector shows units, epoch,
propagation time, element age, inertial speed, inclination, eccentricity and period.
Focus cancels prior flights, respects reduced motion and does not follow continuously.

Source: [CelesTrak GP documentation](https://celestrak.org/NORAD/documentation/gp-data-formats.php)
and [usage policy](https://celestrak.org/usage-policy.php), reviewed 2026-11-15.
The adapter uses the documented `gp.php?GROUP=STATIONS&FORMAT=JSON` OMM-keyword
endpoint. JSON avoids legacy TLE identifier limits. A two-hour disk-persisted guard
prevents repeated downloads on refresh/restart; GET positions and tracks only read
cached elements. Downloads have a 10-second HTTP timeout, 2 MB cap and no redirects
or retries. Any non-200 response persists a halt: inspect the source error and policy
before an operator removes `backend/.satellite-cache.json` and restarts the backend
to authorize recovery.
Transport/parse failures retain elements and the two-hour guard. A corrupt guard
also halts access. Do not routinely delete this ignored cache or run multiple live
workers/instances: this development cache is neither distributed nor cross-process
locked. An organization sharing an IP needs a shared compliant upstream cache.
CelesTrak is credited in the interface. Its policy describes free access, not an
explicit blanket redistribution licence; review intended deployment/use terms.

Pinned [python-sgp4 2.27](https://pypi.org/project/sgp4/) supplies Vallado SGP4 with
WGS72 gravity, not a custom propagator. UTC-aware times become split Julian dates;
TEME kilometres rotate by Vallado GMST into PEF (UT1 approximated by UTC), then an
iterative WGS84 ellipsoid conversion yields latitude/longitude/metres for Cesium.
Polar motion and measured Earth-orientation corrections are omitted: rotation error
can be hundreds of metres. These are visualization predictions, unsuitable for
precision pointing, navigation or collision assessment. Source-element uncertainty
and maneuvers add error. Speed is TEME inertial magnitude, not Earth-relative speed.
The library's internal ID ceiling is isolated using a constant internal label (not
an orbital parameter); external IDs preserve all nine NORAD digits.
The common `observed_at` compatibility field equals propagation time for satellites;
`satellite.position_kind` explicitly identifies a prediction. It is not an observation.

Backend propagation runs off the event loop. The enabled, visible browser requests
positions every 10 seconds; it never initiates an upstream download automatically.
Hidden tabs and other workspace sections pause requests; disabling/unmounting
aborts work and removes owned
markers/tracks. Errors or receipt ages over 30 seconds hide obsolete markers.
Element age over three days is stale; over 14 days or more than one hour ahead of
propagation time is rejected, as are SGP4 errors and below-ellipsoid positions.
A small future epoch within one hour has a signed negative age. Cached elements can
be propagated without upstream connectivity within this window. The backend must
still be reachable; this is not browser-only offline propagation. Retrieval age and
element epoch age are distinct and displayed separately.

The selected satellite's optional dashed surface track predicts **90 minutes at
60-second intervals** (91 samples maximum), recalculated once per minute. Segments
split at the antimeridian; a short gap can remain at the split. Surface samples sit
100 m above the ellipsoid to avoid z-fighting. This is a sampled ground projection,
not a historical trail or full orbit control. Tracks clear on changed selection,
filter hiding or disabled layers. Cesium entities update in place and other layers
and the camera survive surrounding panel changes.

Demo mode uses one small historical Vanguard OMM reference from the
[python-sgp4 sample](https://github.com/brandon-rhodes/python-sgp4/blob/master/sample_omm.json).
It preserves the original epoch and runs on that epoch plus UTC time-of-day (a
simulated 2020 clock, resetting daily). It is explicitly historical demonstration,
never current telemetry. There is no automatic fixture substitution on live failure.
Automated tests mock all provider I/O; one bounded real stations retrieval succeeded
on 2026-11-15 (17 parsed and propagated records, zero rejected). This verifies access
and integration, not ground-truth orbital accuracy. Chromium UI verification used
the deterministic demo; reference-vector tests establish numerical regression evidence.

## Maritime observations and historical trails (Step 9)

The maritime provider independently uses the Step 6 normalized models, provider
protocol, ingestion/cooldown service and source-status contracts. No new dependencies
or database were added. Set these in the **backend shell**; the backend does not load
root `.env` files:

```powershell
$env:ATLAS_MARITIME_MODE = 'demo' # off (default), demo, or aishub
```

Enable Maritime in Layers, then **Check maritime status** for the retained cache or
**Refresh vessels** for an explicit ingestion cycle. Neither enabling the layer nor
moving the camera contacts the AIS provider. There is no automatic maritime polling.
Demo mode contains six labelled synthetic identities: cargo, tanker, passenger,
fishing, unspecified and an antimeridian example. Five synthetic historical samples
per vessel use a fixed 2026-01-01 UTC clock; they never represent live AIS and are
never substituted automatically after live-source failure.

Provider choice: [AISHub's documented HTTP snapshot API](https://www.aishub.net/api)
fits the existing ingestion boundary and includes static/voyage fields alongside
positions. [AISStream](https://aisstream.io/documentation) was considered; its
server-side WebSocket subscription requires a connection/reconnect lifecycle that
is unnecessary for this manual-refresh milestone. AISHub supplies latest reports,
not complete historical voyages; ATLAS history starts with observations it ingests.
Coverage depends on volunteer receivers, not a guarantee of free global service.

For optional AISHub access, set `ATLAS_MARITIME_MODE=aishub`, a server-only
`ATLAS_AISHUB_API_KEY`, `ATLAS_AISHUB_LICENSE_CONFIRMED=true`, and
`ATLAS_AISHUB_BBOX='{"south":51.0,"west":4.0,"north":52.0,"east":5.0}'`.
An eligible contributor account/approved API access is required. Confirm that your
account terms authorize this private use, history and display; the flag is not a
licence. [AISHub terms](https://www.aishub.net/terms), reviewed 2026-11-15, require
credit near public displays and prohibit redistribution of raw messages, vessel
positions and tracks. Live data displays include **Data: AISHub contributors** with
a link. The maritime API is local-only, including reads/history, and is not an
export or public redistribution API. Public hosting requires separate provider-use
review and an authenticated gateway. Do not share the key or log upstream URLs,
which contain its provider-required query parameter. No live credentials or live
AIS response were available for verification.

The fixed HTTPS endpoint uses human-readable JSON, no redirects, an eight-second
HTTP timeout, a 2 MB/500-record ceiling and no automatic retries. Provider requests
are at least 60 seconds apart; `ATLAS_AISHUB_DAILY_REQUESTS` defaults to 100 (1–1440).
429/Retry-After, provider errors, cancellation and malformed batches retain previous
observations without synthetic fallback. Local quota/cache state resets on restart;
run one live process and coordinate the account quota with other clients. Do not
restart to bypass limits. Configured bounds are at most 25 square degrees, with
spans at most 10 degrees. Crossing the antimeridian alternates one half per manual
cycle to preserve the account's one-request/minute allowance. Recent observations
from both halves remain available; coverage is disclosed in Layers.

Models validate nine-digit nonzero MMSIs, finite bounded coordinates/numbers, UTC
observation times and IMO checksums. MMSI is a tracking identity, not a verified
registry allocation or permanent physical-vessel identity. Missing/invalid optional
AIS fields and sentinels become unavailable. SOG is converted from knots to **m/s**;
COG and true heading remain separate degrees. AIS's maximum encoded 102.2 knots can
mean that speed or higher. ETA preserves **UTC month-day/time without a year**;
no year, destination, vessel name or route is invented. Names fall back to MMSI.

Reusable ship symbols prefer true heading, then course; an unoriented circle means
neither is known. Selection is yellow; stale positions are orange. The existing
Inspector shows available vessel fields, observation time, units, source and
freshness. Local name/MMSI, type, speed and navigation-status filters report actual
visible/retained counts; unknown values are excluded when that filter is active.
Real positions become stale at five minutes and disappear after 30 minutes, while
retained source/Inspector states explain errors or expiry. Fixed demo positions
remain visible and explicitly historical. Aircraft and satellite controls coexist.

History retains up to **500 identities × 60 observations, two hours**, lazily pruned
on ingestion/read. It is in memory and is lost on restart. Duplicate times collapse
to a deterministic record, delayed observations sort chronologically and never move
the latest marker backwards. Selected trails connect retained historical samples,
not predicted routes. Lines break at antimeridian crossings, gaps over ten minutes
or implied speeds over 100 m/s; source coordinates are not rewritten. A gap may
also reflect missing coverage or insufficient retained samples. Disabling, hiding
selection by filters, changing selection or leaving the visible globe clears the
trail. All marker/trail resources, clocks and requests clean up on disable/unmount;
hidden tabs pause age work and abort browser requests. Cancellation cannot guarantee
that an already accepted bounded server request stops immediately. AIS is incomplete,
self-reported and unsuitable for navigation or safety decisions.

## Weather intelligence (Step 10)

Weather is off by default. Set backend **shell** variables before starting the
existing launcher (the backend does not load root `.env`):

```powershell
$env:ATLAS_WEATHER_MODE = 'demo' # off | demo | live
# For live use of the free, non-commercial endpoint only:
# $env:ATLAS_WEATHER_MODE = 'live'
# $env:ATLAS_WEATHER_NONCOMMERCIAL_CONFIRMED = 'true'
.\scripts\backend-dev.cmd
```

Enable Weather in Layers, then use geographic search or enter explicit coordinates
in its controls. Location inspection opens the existing Inspector; picking an aircraft,
satellite or vessel restores its existing details. Temperature samples, opacity and
visibility are independent of the other layers. The globe legend remains visible
with model validity time, units, source and coverage while samples are displayed.

The asynchronous, local-only `POST /api/v1/intelligence/weather/query` uses the fixed
[Open-Meteo Forecast API](https://open-meteo.com/en/docs). Current values are weather
model output based on 15-minute data, **not station observations**. Fields include
2 m temperature/apparent temperature/humidity, 10 m wind/direction/gusts, surface
pressure, precipitation, total cloud cover and WMO condition code. Units are °C,
%, m/s, degrees, hPa and mm; the reported interval is retained where supplied.
Missing values stay unavailable. UTC model validity and retrieval times are separate;
model data over 90 minutes old is stale even if freshly retrieved. Future validity
is labeled separately. Model initialization is unavailable, so no forecast lead time
is invented. This milestone does not offer hourly forecasts, historical observations,
reanalysis or archived forecasts; those are distinct provider products.

The overlay is **nine discrete temperature samples**, requested at offsets -1°, 0°,
+1° in both coordinates around the selected location. Latitude clips at the poles;
longitude wraps at the antimeridian. Returned model grid coordinates are used, which
can differ from requested coordinates. The 12 km circles are sample symbols, not
coverage footprints. There is no interpolation, filled global heatmap or claimed
coverage between samples. Colors clamp to a fixed -20 to 40 °C legend; Inspector
values remain unclamped. No suitable display-ready global raster was integrated.

Refresh reuses a 10-minute cache (32 query keys); errors cache for one minute. No
background weather polling or camera-driven queries occur. New locations/overlay
requests use a shared lock, one upstream batch/minute, conservative two-call-per-point
accounting and at most 180 accounted calls/day locally. No automatic retry or redirect;
a later manual cycle retries after cooldown. HTTP timeout is eight seconds per phase,
with a 12-second API deadline, 100 kB response limit and nine-sample maximum. Hidden
tabs/workspaces abort requests and pause the age clock; disabling removes overlay
resources. Returning may query the server cache. Browser abort cannot recall already
accepted server work. Limits/cache are process-local and reset on restart; do not
restart to bypass quotas. Multiple workers/public deployments need shared limits,
authenticated routing and coordinated provider usage.

[Open-Meteo terms](https://open-meteo.com/en/terms) restrict the free service to
non-commercial use: fewer than 600 calls/minute, 5,000/hour and 10,000/day;
[pricing](https://open-meteo.com/en/pricing) also lists 300,000/month and paid commercial
access through a separate customer endpoint. Multi-location/variable requests may
count as multiple calls. Data licensing under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) is distinct from permission
to use the hosted free API. Required linked attribution appears beside the data.
Commercial or promotional deployment must review current terms and use an appropriate
paid agreement; this adapter supports only the free non-commercial endpoint, no keys.

Demo uses deterministic, bounded **synthetic** January 2026 data and never substitutes
for failed live access. Optional backend `ATLAS_WEATHER_DEMO_SCENARIO` values are
`normal`, `empty`, `stale` and `error`; default `normal` is already historical/stale
against the real clock, while `stale` uses January 2025 validity. Unit tests mock all
external HTTP. One bounded real Open-Meteo location request succeeded during Step 10;
live regional batches were not requested. Model uncertainty, variable model resolution
and provider availability remain limits. This is situational context, not a forecast
warning, navigation or safety service.

## Earthquake and seismic intelligence (Step 11)

Set backend shell variables before starting the existing launcher (root `.env` is
not loaded by the backend):

```powershell
$env:ATLAS_SEISMIC_MODE = 'demo' # off (default) | demo | usgs
.\scripts\backend-dev.cmd
```

Enable Earthquakes in Layers and use **Refresh earthquakes**. USGS mode uses the
fixed [Earthquake Catalog FDSN endpoint](https://earthquake.usgs.gov/fdsnws/event/1/)
with GeoJSON, earthquake-only events, a selected 1-, 7- or 30-day occurrence window,
most-recent ordering and a 1,000-record cap. Only the selected window is requested;
no startup fetch, camera-driven requests or automatic provider polling occur.
Changing the window explicitly refreshes that window. A cap warning means the
returned catalog can be incomplete; local filters do not recover excluded events.
[USGS recommends summary feeds](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php)
where possible; bounded catalog queries give this implementation a hard result limit.
Summary feeds update every minute; catalog records can arrive late or be revised.

`GET /api/v1/seismic/events`, `GET /api/v1/seismic/sources` and local-only
`POST /api/v1/seismic/refresh` use the existing ingestion cache/resilience cycle.
`days` accepts only 1, 7 or 30. Event reads support bounded `limit`, `search`,
`min_magnitude`, `max_magnitude`, `min_depth`, `max_depth`, and complete
`south/north/west/east` bounds. West greater than east crosses the antimeridian.
Reads never contact USGS. Three fixed window snapshots use a five-minute cache TTL,
shared one-upstream-request/minute guard, no automatic retries or redirects,
eight-second HTTP phase timeouts, shared ten-second fetch deadline and 2 MB payload
limit. Manual refresh is cooldown-controlled; server failures retain the prior
snapshot and mark it stale, never substitute demo. Cache/guards are per process and
reset on restart; public/multiple-worker deployments require authenticated refresh
routing and shared limits. Do not restart to bypass cooldowns.

The dedicated event schema preserves stable IDs, finite coordinates and magnitudes,
magnitude type, signed depth in km, place, occurrence and revision times in UTC,
source/status, optional tsunami flag, felt-report count and significance score.
Missing values remain unavailable. Unsafe detail URLs are removed; links are limited
to HTTPS USGS event pages. Latest provider revision wins duplicate IDs; explicit
newest deletions and events absent from a successful full bounded response are
removed. Failed fetches retain the last successful data. Earlier revisions do not
replace newer cached event details when the ID still appears.

Inspector distinguishes occurrence and revision times; Layers also shows retrieval
time. Source generation age over 15 minutes, cache expiry or an error marks the
catalog stale; an old
occurrence does not imply a stale catalog. Depth can be negative; magnitude types
are not assumed interchangeable. Tsunami flags do not confirm a tsunami or give a
safety clearance. ATLAS is not an official emergency warning system.

Markers show epicenters at ellipsoid height plus a small visibility offset, not
hypocenters or physical impact footprints. Diameter is `6 + 2 * magnitude` pixels,
clamped to 6-24 px; unknown is 7 px. Colors are blue below 3, amber from 3 to below 5,
red at least 5, gray for unknown and yellow for selection (4 px larger). These are
visual categories, not a hazard assessment. Cesium's supported screen-space
clustering uses a 35 px range and minimum three events above 80 km camera height.
Cyan symbols carry member counts, never summed magnitude. Click a cluster to zoom;
below 80 km, events display individually. Selected events are highlighted separately
and excluded from cluster counts. Controls list the first 50 filtered events for
keyboard inspection; search can narrow the bounded catalog further.

Magnitude/depth, place/ID and geographic filters operate locally without requests
per keystroke. Missing numbers are excluded when a numeric filter is active.
Selection survives revisions and filters; removed events receive an honest message.
Disabling or hiding the layer cancels browser requests and removes its data source,
clustering listeners and selection resources while preserving other layers/camera.
Hidden tabs/workspaces pause the age clock; returning rechecks the server snapshot.
Browser cancellation cannot recall work already accepted by the server.

Demo is deterministic **synthetic** January 2026 data with a displayed fixed clock,
multiple types/magnitudes/depths, missing fields, dateline/regional examples and 36
dense events. A second refresh revises `demo-main` and removes `demo-retired`.
`ATLAS_SEISMIC_DEMO_SCENARIO` optionally selects `normal`, `empty`, `stale` or `error`.
Tests mock external HTTP and require no network or credentials. One bounded live
24-hour USGS retrieval succeeded during Step 11; browser QA used synthetic fixtures.

[USGS-produced information is generally public domain](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits),
with exceptions for third-party material. Linked USGS credit accompanies the data;
no logo or endorsement is implied. Completeness, initial locations/depths and
magnitudes can vary; revised/deleted IDs and bounded response truncation affect the
visible catalog. No earthquake prediction or impact estimates are implemented.
Selected-time occurrence exploration is available through the Step 12 timeline below.


## Intelligence timeline and historical playback (Step 12)

The timeline below the globe is shared by Layers and Inspector. **Live/current**
restores the existing source behavior. To explore collected data, enable and
refresh the desired sources in live mode, then choose **Load retained history**.
This reads local caches once; it does not download historical coverage. Reload
explicitly to include observations collected since the last read. The Timeline
navigation item keeps the same globe and camera.

Use the keyboard-operable time slider, Play/Pause, one-minute backward/forward
steps and 0.5x/1x/2x speeds. Range and data availability exposes UTC range endpoints,
the available envelope and limitations. Endpoints must stay inside that envelope;
its interior can contain gaps. Playback stops at the selected upper bound and
pauses when the tab is hidden, the workspace is left, or reduced motion is enabled.
Reduced motion still allows deliberate playback. Playback uses monotonic elapsed
time, updates at most once per second, and does not follow system-clock jumps.

| Layer | Historical behavior |
| --- | --- |
| Aircraft | Last retained source observation at/before selection, held at its actual position for at most 60 seconds; older gaps are empty. Stable source/ICAO identity; no invented paths or interpolation. |
| Maritime | Reads the existing AIS history store, with a 120-second sample hold. Selected-time trails exclude future samples and retain existing gap/speed/dateline segmentation. Lines connect samples, not verified traveled routes or predictions. |
| Earthquakes | Occurrence within `(selected UTC - window, selected UTC]`; choose 15 minutes, 1 hour or 24 hours. Magnitude/depth/place/region filters still apply. Latest retained revisions are used, including removals from newer cached windows; this does not reconstruct the catalog as known at an earlier date. |
| Satellites | Local SGP4 calculations at exactly the selected UTC using cached elements. Supported from one hour before through 14 days after element epoch, including synthetic mode. Epoch, signed age and prediction time remain visible; uncertainty increases after three days. Failures/out-of-window positions are unavailable. Existing 90-minute ground tracks remain a live-mode feature and are explicitly disabled during historical playback. |
| Weather | No recorded historical series from the current adapter, so real weather is unavailable. Current weather is never replayed as historical weather. Only the explicit synthetic timeline fixture supplies a timestamped model sample with a bounded validity interval. |

Inspector identifies live/historical mode, selected UTC, original source times,
source, observation/event/model/prediction semantics and unavailable selections.
Aircraft ingestion time is retained separately. Individual AIS ingestion time is
unknown and remains unavailable. Source cache freshness and history-read time are
separate metadata; neither is an event occurrence time or a prediction epoch.
Selection survives missing intervals. Source refresh buttons are disabled in
historical mode; local filters and visibility controls remain available.

Aircraft history is **process-local and non-durable**: two hours, 60 samples per
source/ICAO identity, 5000 records total and an 8 MiB serialized-payload budget.
Out-of-order samples are sorted; duplicates/conflicts resolve deterministically.
AIS retains its two-hour/500-vessel/60-samples-per-vessel limits, now also capped at
8 MiB of serialized payload and 16 KiB per record. Python/browser heap overhead is
additional; these are payload budgets, not exact measured heap sizes. No database,
Redis, new aviation provider or new dependency was introduced.

**Synthetic timeline demo** works with every external provider off. Enable the
wanted layers in Layers after loading it. Its reproducible 15-minute range starts
at the existing reference orbit's October 2020 epoch; the orbit is never re-epoched.
All aircraft, vessel and earthquake records in this dedicated fixture are synthetic
and newly assigned demonstration timestamps. Aircraft samples occur at minutes
0/1/2 and 10/11/12, vessels at 0/3/9/12, and earthquakes just after 0/5/10. Gaps
remain visible. A synthetic weather point near 47 N, 8 E is available only in the
first two minutes. The demo is separate from recorded observations and is never
an automatic fallback after an error.

Local-access-only, typed, read-only endpoints:

- `GET /api/v1/timeline/history?demo=false`: cached observations/events, original
  source fields, ingestion times where known, source status/freshness, UTC bounds,
  read time and truncation indicator. Optional paired timezone-aware `start`/`end`
  accept at most 30 days; `limit` is 1-5000. Defaults use the retained envelope,
  bounded to 30 days. Results cap observations at 5000/8 MiB and events at 1000;
  cap warnings also reflect cached seismic catalog truncation. Empty bounds mean
  no available history/elements. `demo=true` selects the dedicated fixture.
- `GET /api/v1/timeline/satellites?at=<timezone-aware timestamp>&demo=false`:
  selected-time predictions, calculation time and failed/unavailable count. At
  most 100 cached satellites; no element downloads. Demo elements are parsed once
  and reused. Prediction requests coalesce over 180 ms during scrubbing, cancel
  superseded work and run at most once per playback tick while the layer is active.

Both endpoints retain the existing localhost/cross-site restriction and FastAPI
`detail` errors/422 validation. Frontend requests have bounded deadlines and abort
on relevant transitions/unmount; cancellation cannot recall server work already
accepted. Pending satellite entities are hidden, then reused on completion, so an
old-time position is never shown as a new-time prediction. No provider requests
occur on playback ticks. Camera/viewer resources remain independent of the clock.

Limitations: history can only contain collected samples; retention, source quotas,
provider coverage and catalog caps can leave large gaps. No precise orbital
reconstruction, historical catalog versions, historical weather provider, forecast
series or durable archive is supplied. Existing source licensing and
attribution requirements still apply. This is not operational navigation or a
warning system.

## Cross-layer search and regional analytics (Step 13)

Global search retains geographic coordinates and optional place geocoding as its
default scope. Choose **Available intelligence objects / events** to search names,
aircraft callsigns/ICAO24, satellite NORAD IDs, vessel MMSIs and earthquake places/IDs.
Matching is case-insensitive and accepts partial identifiers, over currently loaded
or retained data only. Submit explicitly; intelligence search never contacts a
provider. Results include hidden/filtered records, source, stable source/category
identity, timestamp meaning, freshness and synthetic classification. Search shows
at most 100 matches; Tab and arrow keys navigate result buttons. Geographic request
cancellation, coordinates, recents, bookmarks and optional OpenCage search remain.

Open **Region analytics** beside Layers. Enter south/north/west/east bounds, or
select two opposite corners on the globe. A cyan marker identifies the first corner;
camera inputs pause until completion or cancellation. Escape or the cancel button
restores controls. Two-corner selection uses the shorter longitude span; manual bounds
support larger spans, antimeridian wrapping (west greater than east), poles and the
whole world. Focus respects reduced motion; Clear removes the overlay. All queries
scan only bounded local layer data, so large geographic extents add no upstream load.

Each category reports **total available**, **matching filters** and **visible** counts
inside the region, deduplicated by category/source/identity. Matching results and
exports respect existing filters. Visible-only analysis is the default; uncheck it
to include retained records from hidden layers. These panel options reset when the
dialog reopens; the selected region persists for the session. No retained regional
samples/events means **unavailable coverage**, never evidence of zero activity.
Weather counts are samples, not events or continuous area coverage. Provider caps,
sparse sampling, source freshness and retention gaps constrain all summaries.

The existing timeline supplies all positions and times: live uses available current
snapshots; history uses recorded aircraft/vessel observations with the existing
60/120-second holds, supported cached-element SGP4 predictions and earthquake
occurrence windows. Weather requires timestamped validity; real historical weather
remains unavailable. No interpolation, extra timeline, history archive, provider
refresh per tick or new analytics endpoint exists. Selecting a result focuses its
position and opens the existing category Inspector without changing timeline mode.
Retained weather inspection uses existing samples without a new weather query.
Disappeared or missing-time records remain unavailable.

**Export CSV / Export GEOJSON** exports the entire currently analyzed set, capped at
1000 unique records and 2 MiB UTF-8, with no silent truncation. Matching lists paginate
50 at a time. Exports contain identity/category, WGS84 longitude/latitude in degrees,
source attribution, observation/prediction/occurrence/model-validity classification,
timestamps, orbital epoch/event revision/weather validity interval where applicable,
selected-time mode, earthquake window and region context. They do not copy all
provider-specific measurement fields. CSV quotes fields and neutralizes formula
prefixes; GeoJSON uses valid Point geometries with longitude first. Empty, invalid,
oversized or mixed restricted sets cannot export; narrow filters/visibility first.

Only the explicit synthetic source allowlist and
[USGS public-domain earthquake catalog](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits)
can export, with attribution embedded. Real OpenSky observations remain disabled
under their disclosure/licensing restrictions; [AISHub terms](https://www.aishub.net/terms)
prohibit passing on raw vessel positions and tracks. Real orbital exports remain
disabled pending redistribution review. Real weather export is also conservatively
disabled: [Open-Meteo's CC BY 4.0 data licence](https://open-meteo.com/en/terms) does
not prohibit redistribution, but this export path does not yet package its full
provider-specific redistribution metadata. A demo flag alone never enables a real
provider export. Synthetic timeline fixtures exercise search, deterministic region
counts, gaps and both formats with external providers off.

No global catalog, activity/risk inference, anomaly detection or prediction beyond
existing SGP4 is provided. Search and analytics add no dependencies or backend API.
