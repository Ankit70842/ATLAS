# ATLAS progress

## Step 1 — complete (2026-11-15)

- Independent local `atlas` repository on `main`.
- React + TypeScript + Vite frontend with a minimal, responsive foundation screen.
- Python + FastAPI backend with modular `/health` route and typed JSON response.
- Independently runnable tests, frontend lockfile, pinned backend requirements and verified environment snapshot.
- Windows development commands, setup documentation, environment example and Git ignore/line-ending rules.
- No future monitoring features implemented; Step 2 awaits user approval. No Git remote or push.

## Verification results

| Check | Result |
| --- | --- |
| Frontend clean `npm.cmd ci` | PASS; 87 packages installed, audit reported 0 vulnerabilities |
| Frontend Vitest | PASS; 2 tests |
| TypeScript + Vite production build | PASS; output in `frontend/dist` |
| Frontend dev server | PASS; Vite ready on 127.0.0.1:5173 |
| Frontend HTTP smoke checks | PASS; HTML and transformed App.tsx both HTTP 200, application status present |
| Backend dependency installation | PASS; Windows CPython 3.12.16 virtual environment |
| Backend pytest | PASS; 2 tests, 1 upstream deprecation warning |
| Backend `pip check` | PASS; no broken requirements |
| Backend Uvicorn startup | PASS on 127.0.0.1:8001 |
| Live `GET /health` | PASS; HTTP 200, `{"status":"ok"}` |

Frontend component tests use server rendering; no browser interaction or visual browser QA was performed. The backend health check confirms application process health only.

## Known issues and environment notes

- Port 8000 was already occupied by an unrelated local process. Left it untouched and verified ATLAS on 8001; README documents the override.
- This machine's default Python is MSYS/MinGW, which could not install Pydantic's native dependency. Downloaded uv and standard Windows CPython into ignored `.tools/`, then recreated `backend/.venv` using `.tools/python/cpython-3.12.16-windows-x86_64-none/python.exe -m venv --clear backend/.venv`. Normal Windows installations can follow README directly. `.tools` is a local bootstrap artifact, not an application dependency.
- Starlette's TestClient emits one AnyIO `BlockingPortal` deprecation warning. Tests pass; no application error or suppression added.
- Sandbox restrictions required elevated tool execution for network installs, Vite's config loader and Git metadata writes. No system execution policy was changed.
- An initial frontend audit finding was resolved by updating Vite/Vitest. A clean install and final audit passed. One clean-install attempt encountered Windows file locking while Vite was running; stopping the ATLAS dev server resolved it.

## Next milestone

Steps 1–4 are complete following the verification records below. Step 5 (geographic
search) awaits explicit approval and has not been started.

## Step 2 inspection (2026-11-15)

Inspected all 25 tracked files, lockfile metadata, installed dependencies, launchers,
tests, Git history and runtime versions before editing. Clean starting tree at
`a6a7ddf`; Node 22.19.0, npm 10.9.3 and virtual-environment Windows CPython 3.12.16.
TypeScript is already strict. No ESLint, Prettier, Ruff or CI exists. Tests use
server rendering and TestClient. Backend import/router structure is appropriate.
Launchers lack prerequisite diagnostics and still default to port 8000; README
agrees with that outdated default. Root environment example contains no settings.
Starlette 0.49.3 references `anyio.abc.BlockingPortal` at import, causing the
documented upstream warning with AnyIO 4.16.0. Preserve the architecture and UI.

## Step 2 completed (2026-11-15)

- Preserved strict TypeScript, the existing page design and the modular FastAPI API.
- Added flat ESLint configuration for TypeScript, React, Hooks and Refresh;
  conflict-free Prettier, lint/typecheck/format scripts and LF source line endings
  with CRLF Windows launchers. Formatted only files covered by frontend checks.
- Added a real React DOM mount test and validated development proxy configuration.
- Added Ruff lint/import/format rules and development requirements. Backend API
  tests still pass; added environment/default/CLI port validation tests.
- Default backend port is now 8001, with shell and CLI overrides, loopback-only
  startup and useful prerequisite errors. Launchers do not reinstall dependencies.
- Added a root-env-configurable Vite development proxy for relative `/api` requests.
  No application feature, browser API integration or broad CORS policy was added.
- Updated environment documentation, ignore rules, setup/run/troubleshooting steps.
- Added independent frontend/backend GitHub Actions jobs with locked installs,
  maintained Actions, dependency caching, read-only permissions and job limits.

### Dependency decisions

Audited rather than blindly upgrading. Existing Starlette and pytest pins had
advisories. Updated FastAPI 0.121.0 to compatible 0.135.4, pinned patched Starlette
1.3.1 and pytest 9.0.3, and added Ruff 0.14.5. Other backend pins remain unchanged.
Frontend runtime/build versions were retained. Scoped a minimatch 11 override to
the TypeScript lint parser to address GHSA-g3hv-75wg-m249; lint and `npm ls` pass.
Installed jsdom 27.4.0, compatible with this machine's Node 22.19.0.

### Final verification

Commands below were actually executed; frontend commands run in `frontend`, backend
commands in `backend` unless explicitly stated. Windows Python is the existing
`.venv/Scripts/python.exe`, not MSYS Python.

| Command/check | Actual result |
| --- | --- |
| `npm.cmd ci --cache .npm-cache` | PASS; clean lockfile install, audit: 0 vulnerabilities |
| `npm.cmd ls --depth=0` | PASS; no invalid/missing direct dependencies |
| `npm.cmd run lint` | PASS; zero warnings |
| `npm.cmd run typecheck` | PASS |
| `npm.cmd run format:check` | PASS |
| `npm.cmd test` | PASS; 12 tests across 3 files |
| `npm.cmd run build` | PASS; TypeScript and Vite production build |
| `python -m pip install -r requirements-lock.txt -r requirements-dev.txt` | PASS; lock and declared requirements agree |
| `python -m pip check` | PASS; no broken requirements |
| `python -m ruff check .` | PASS |
| `python -m ruff format --check .` | PASS; all 7 Python files formatted |
| `python -m pytest` | PASS; 12 tests, 2 upstream warnings |
| Root invocation: `backend/.venv/Scripts/python.exe -m pytest backend` | PASS; 12 tests |
| `python -c "from app.main import app; print(app.title)"` | PASS; ATLAS API |
| `uv tool run --from pip-audit pip-audit -r requirements-lock.txt --no-deps --disable-pip` | PASS; no known vulnerabilities in complete pinned snapshot |
| `actionlint .github/workflows/ci.yml` (1.7.12) | PASS; no diagnostics |
| Frontend launcher from outside project root | PASS; port 5173, HTML and transformed React module served |
| Backend launcher default startup | Port 8001 occupied; conflict visible, no unrelated process terminated |
| Backend shell override to 8002 | PASS; live `/health` HTTP 200 with `{"status":"ok"}` |
| Vite `/api/health` with target 8002 | PASS; real backend response HTTP 200 |
| Real copied project path containing spaces, launchers invoked from its parent | PASS; frontend 5174, backend 8003, HTML/React module/proxy/health HTTP 200 |
| CLI `--port 8003` overriding invalid shell variable | PASS; backend starts |
| Missing frontend dependencies / missing Windows venv | PASS; actionable messages, exit 1 |
| Invalid backend port | PASS; clear parser error, exit 2 |
| Git diff and ignore checks | PASS; no whitespace errors; env/dependencies/builds/caches ignored |
| Versioned-candidate generated-folder and common secret-signature scan | PASS; zero matches; no actual credentials added |

The initial Ruff format check identified `app/dev.py`; formatting it resolved the
failure and both Ruff checks were rerun successfully. All ATLAS smoke-test servers
started in this step were stopped after verification. Existing listeners on 8000
and 8001 were left untouched. No third-party service calls occur during tests.

### Known warnings, limitations and follow-up

- ESLint 9.39.5 is deprecated upstream. The current `eslint-plugin-react` peer range
  supports only through ESLint 9, so the compatible pair is retained without force
  or legacy peer installation. It does not fail checks; migrate both together when
  React lint support for ESLint 10 is available.
- Starlette 1.3.1 still references the deprecated AnyIO `BlockingPortal` alias and
  also warns about its HTTPX-to-HTTPX2 TestClient transition. These are upstream
  test-only warnings and do not block startup, tests or development. No warning
  filters or dependency source patches were added. Resolve with a tested compatible
  Starlette/client update; avoid replacing the test client solely to hide warnings.
- A preliminary synthetic directory-junction alias caused Vite's dependency
  optimizer to fail. Ordinary launch paths and a real directory containing spaces
  passed. Launch through the actual checkout path; junction alias support is not
  included in this milestone.
- Port 8001 startup could not be verified successfully because it is occupied.
  Default parsing is tested; the same launcher passed using safe overrides.
- actionlint validated workflow syntax locally. Ubuntu/GitHub-hosted execution
  remains unverified because the repository has not been published or pushed.
- jsdom validates DOM mounting; no real-browser visual or end-to-end test is
  claimed. The existing page design remains unchanged.
- Audits report no known vulnerabilities, not a guarantee of absence of defects.
  The simple signature scan is not a comprehensive secret-detection service.

### Local history

- `6c19d1d`: frontend quality checks, DOM/configuration tests and development proxy.
- `206e9e3`: backend quality/dependency fixes and Windows startup configuration.
- Final CI/documentation commit records this verified milestone; see `git log`.

No GitHub push. No new critical issues identified. Next planned milestone is
**Step 3: dashboard UI**, pending explicit approval.

## Step 3 — premium dashboard foundation (2026-11-15)

### Inspection and scope

Started from clean `96802d0`. Read README, milestone records, frontend components,
CSS, strict TypeScript configuration, dependency manifests/installed versions,
existing tests, proxy configuration, launchers and Git history before editing.
Retained React/Vite/FastAPI, all quality configuration, CI, ports and launcher
behavior. No application dependencies were added; package manifests and lockfile
remain unchanged. Browser tools were installed separately under ignored `.tools`.

### Completed interface

- Restrained slate/blue design tokens, consistent controls, spacing and typography;
  system fonts, monospaced telemetry placeholders and a small reusable SVG icon set.
- Full-height dashboard with desktop navigation, compact laptop rail, mobile
  navigation drawer, top toolbar and status bar. Active navigation changes between
  Global View, Activity, Timeline and Bookmarks; future integrations stay unavailable.
- Dedicated visualization module with a static wireframe illustration and explicit
  “3D Globe Coming in Step 4” message. No real maps, geographic objects or telemetry.
- Reusable inspector with close/reopen, collapsible metadata/source sections,
  unavailable timestamps and empty/loading/error variants. It becomes a modal
  drawer below 1024px and preserves an open selection panel across resize.
- Five-category layer panel with explanations, disabled toggles/filters and no
  invented counts. Navigation also clearly disables future intelligence layers.
- Search input, clear action, results region, empty/loading/error variants, Ctrl+K
  and Command+K shortcut, and explicit Step 5 unavailability. No search API calls.
- Working sidebar/density/motion settings, validated local storage, safe session
  fallback when storage fails and reset. System reduced motion is always respected.
- Real `/api/health` client validates HTTP and JSON, aborts after five seconds,
  distinguishes checking/connected/disconnected and supports manual retries.
  Requests and timers clean up on unmount; no continuous polling. “Connected” is
  the last successful health result; hover text includes the actual check time.
- Semantic landmarks, visible focus, skip link, native background inertness,
  explicit Tab/Shift+Tab wrapping, Escape dismissal, focus restoration and named,
  keyboard-focusable scroll regions. Only one overlay is shown at a time.

### Actual regression results

Frontend commands ran in `frontend`; backend commands ran in `backend` using the
existing Windows CPython 3.12 virtual environment.

| Command/check | Result |
| --- | --- |
| `npm.cmd run lint` | PASS; zero warnings |
| `npm.cmd run typecheck` | PASS |
| `npm.cmd run format:check` | PASS |
| `npm.cmd test` | PASS; 40 tests, 6 files |
| `npm.cmd run build` | PASS; 45 transformed modules |
| `python -m ruff check .` | PASS |
| `python -m ruff format --check .` | PASS; 7 Python files |
| `python -m pytest` | PASS; 12 tests, 2 existing upstream warnings |
| Existing backend launcher with `--port 8002 --no-reload` | PASS; Uvicorn started |
| Frontend development startup on 5173 | PASS |
| Direct backend `/health` on 8002 | PASS; HTTP 200, `{"status":"ok"}` |
| Existing Vite `/api/health` proxy | PASS; HTTP 200, same real response |
| Infrastructure regression diff | Backend, launchers, package manifests, lockfile and proxy unchanged |
| Git whitespace and generated-file review | PASS; browser artifacts/caches ignored; only intentional screenshots tracked |

Original SSR/DOM identity and honest-scope tests remain; assertions were updated to
the new dashboard heading and semantic main element. Added behavior tests cover
navigation active states, collapse/expand, inspector, search shortcut/input/clear,
dialog cancel/focus return, unavailable layers, stored defaults/invalid values,
storage failures, settings/reset, responsive drawer selection, real health contract
validation, checking/failure/timeout/recovery and cancellation/timer cleanup.
Unit network calls are mocked and tests require no running backend.

### Browser and visual verification

Used Playwright 1.65.1 with Chromium 159.0.8154.6 on Windows. Opened the real local
application and inspected actual screenshots, not generated mockups.

| Viewport | Final layout result |
| --- | --- |
| 1920 × 1080 | Expanded sidebar, central viewport, docked inspector; no page overflow |
| 1440 × 900 | Expanded sidebar, central viewport, docked inspector; no page overflow |
| 1366 × 768 | Compact rail, inspector initially closed; no page overflow |
| 1024 × 768 | Compact rail and usable viewport; no page overflow |
| 768 × 1024 | Drawer navigation/inspector; no page overflow |
| 390 × 844 | Compact toolbar, full-width viewport and modal panels; no page overflow |

Also visually inspected search, settings, layers, mobile navigation, inspector and
settings overlays. Checked typography, spacing, panel alignment, visible focus,
disabled states, metadata empty states and scroll behavior. Desktop/mobile review
screenshots are tracked under `docs/screenshots/`; additional local QA captures
remain in ignored `.tools/step3-qa`.

Browser interaction checks passed for navigation/collapse, inspector close/reopen,
search focus/clear, Ctrl+K, Tab wrapping, Escape/focus return, settings persistence
across reload/reset, repeated overlay switches, reduced-motion emulation and mobile
drawer dismissal. A delayed health response exercised the five-second timeout;
HTTP failure and retry/recovery were tested through browser routes, then routing
was removed and the real backend connection was verified again. The workspace
remained usable during failure. No fabricated data feeds were used.

Final axe scans reported **zero violations across 12 views**: desktop Global View,
Activity, Timeline, Bookmarks, search, layers, settings, the inspector adapting on
resize, mobile Global View, navigation, inspector and settings. Fresh normal-use
console/page-error collection reported **zero errors**. A deliberate HTTP 503 in the
failure test produced the expected resource error, not an unhandled application
exception. An initial missing favicon was fixed with a local SVG favicon.

Verification found and resolved a Fast Refresh export warning (moved the shared
layer catalog), dialog focus wrapping, label/name alignment, skipped empty-state
heading level and a scroll region lacking keyboard focus. All affected checks were
rerun. Laptop review also led to tighter compact navigation and readable labels.

### Performance and remaining limits

- Final build: JavaScript 246.72 kB / 76.45 kB gzip; CSS 21.68 kB / 5.08 kB gzip.
  No mapping/charting/global-state library, external font or heavy animation added.
  No formal LCP, memory, CPU or WebGL performance benchmark is claimed.
- Chromium is verified; Firefox, WebKit, real touch devices and screen-reader
  operation have not been tested. Axe results do not establish full compliance.
- Native dialog and modern matchMedia support are expected. Very short windows may
  scroll; the six listed viewport sizes were the measured targets.
- Live feeds, actual globe, geographic search, selection data, bookmarks persistence,
  AI, authentication and databases are intentionally unavailable. Reusable loading
  and error variants are tested components, not pretend provider activity.
- Existing ESLint compatibility deprecation and the two upstream backend TestClient
  warnings remain as documented in Step 2. No warnings were suppressed.
- Backend 8001 remains the default; this machine's occupied default ports were left
  untouched and verification used the documented 8002 override.
- Production must supply same-origin `/api` routing. The Vite development proxy is
  not production hosting. The app remains usable if backend routing is unavailable.
- CI configuration is unchanged; remote GitHub execution is still unverified.

Step 3 is complete and ready for review. No unresolved critical UI defect was found
in the verified scope. Step 4 (CesiumJS globe) is next and is **not started**.

### Step 3 local history

- `e67a75d`: verified responsive dashboard, accessibility, health integration and tests.
- A separate documentation commit contains this record and the reviewed screenshots.
  No history was rewritten and no remote push was performed.

## Step 4 — interactive CesiumJS Earth (2026-11-15)

### Inspection and implementation

Started from clean `8a6bef5`. Read the setup/progress records, viewport, shell,
responsive CSS, telemetry placeholders, preference persistence, tests, manifests,
proxy, launchers and Git history before editing. Preserved backend architecture,
dashboard panels, search/layer unavailable states and quality tooling.

- Installed the official, pinned `cesium==1.147.0` npm package without a React
  wrapper. Node's declared minimum is now 22.17, matching Cesium; tested on 22.19.0.
  No unrelated frontend packages were upgraded.
- `scripts/prepare-cesium.mjs` copies matching Assets/Workers/ThirdParty/Widgets and
  license notices into ignored public assets on `predev` and `prebuild`. Vite's
  `CESIUM_BASE_URL` points to `/cesium/`; production output includes these resources.
- Added `GlobeViewer`, a lazy engine adapter and a small typed lifecycle handle.
  Camera command planning and coordinate formatting/store logic are separate from
  initialization. Future tracking models are not coupled to the engine.
- Local Natural Earth II raster tiles use a GeographicTilingScheme and correct TMS
  Y ordering. Cesium's packaged license and Natural Earth's official public-domain
  terms were checked. Credits remain visible; no remote tiles are requested in
  default mode. Ellipsoid terrain is labelled, with no elevation/building claim.
- Optional browser-public `VITE_CESIUM_ION_TOKEN` is documented. AERIAL imagery is
  requested through the official ion API only when supplied, with local fallback
  on timeout/provider failure. No credentials are committed or required.
- Added zoom in/out, deterministic home, reset over the current center and north-up
  controls. Limits are 1.5 km–60,000 km; new commands cancel flights. Home is
  25° E / 20° N / 20,000 km. Reduced-motion settings remove transitions.
- Actual cursor/ellipsoid coordinates and camera altitude reach the existing status
  bar through a dedicated subscription. Updates are throttled to 200 ms; unrelated
  dashboard components do not rerender for each telemetry sample. Pointer exit or
  picking space clears cursor coordinates. Invalid values display unavailable.
- ResizeObserver updates the renderer during sidebar/inspector transitions without
  recreating the viewer or moving its camera. Request-render mode, static clock,
  CSS-pixel rendering and background-tab pausing limit unnecessary work.
- Added bounded loading and error/retry states: 12-second imagery feedback and a
  15-second initialization deadline. Worker errors, WebGL absence, context loss and
  imagery failure are contained. A failed renderer does not silently resume when
  the tab becomes visible. Late async results are ignored/destroyed after unmount.
- Cleanup removes input handlers, observers, events, deadlines, subscriptions and
  the Cesium viewer. Strict Mode and pending initialization are covered by tests.

### Automated verification actually executed

Frontend commands below ran in `frontend`; Python commands used the existing
Windows CPython 3.12.16 venv. The first resumed verification attempt was blocked by
an account usage-limit failure in automatic approval review, not a safety finding.
After the user's continuation, the command was rerun successfully.

| Check / command | Result |
| --- | --- |
| `npm.cmd install cesium@1.147.0 --save-exact` | PASS; dependency installed and locked |
| `npm.cmd ci --cache .npm-cache` | PASS; clean install, 389 packages added; audit 0 vulnerabilities |
| `npm.cmd ls --depth=0` | PASS; compatible direct dependencies |
| `npm.cmd audit --cache .npm-cache` | PASS; no known vulnerabilities |
| `npm.cmd run lint` | PASS; zero warnings |
| `npm.cmd run typecheck` | PASS |
| `npm.cmd run format:check` | PASS |
| `npm.cmd test` | PASS; 66 tests in 9 files, including all 40 earlier tests |
| `npm.cmd run build` after clean install | PASS; 1,686 modules; visible Cesium chunk-size warning |
| `python -m ruff check backend` from root | PASS |
| `python -m ruff format --check backend` from root | PASS; 7 Python files |
| `python -m pytest backend` from root | PASS; 12 tests, 2 existing upstream warnings |
| Backend launcher on 8002 and live `/health` | PASS; HTTP 200, `{"status":"ok"}` |
| Vite development proxy `/api/health` | PASS; same real health response |
| Windows frontend launcher `--port 5174` | PASS; prepared assets and started Vite |
| Production preview on 4173 | PASS; real Earth, zoom/home and updated altitude |
| Production worker and base tile requests | PASS; both HTTP 200, one active canvas |
| Git whitespace / generated artifact review | PASS; generated Cesium assets and dist ignored |
| Common secret-signature scan of versioned candidates | PASS; no matches; no actual tokens used |

New unit tests cover deterministic camera commands/limits, invalid pose recovery,
coordinate/altitude formatting, invalid coordinates, telemetry subscriptions,
loading/initialization failure/deadline/retry, reduced-motion command dispatch,
recoverable imagery warnings, cancellation, cleanup, late initialization and Strict
Mode replay. Unit tests mock our renderer boundary and never request real imagery.
The existing app tests were updated only where the placeholder's text changed.

Initial TypeScript checks caught unsupported Viewer `sun`/`moon` constructor
options and optional scene members; these were corrected to supported Scene APIs.
All affected checks were rerun successfully. No test failures remain.

### Actual Chromium and visual verification

Playwright 1.65.1 / Chromium 159.0.8154.6 on Windows rendered the real Cesium scene.
The WebGL renderer reported Intel UHD through ANGLE/D3D11, not RTX 4050.

- Drag changed the camera longitude; wheel and both zoom buttons changed altitude.
  Home returned the exact deterministic pose. Ctrl-drag and north-up worked; reset
  returned global altitude over the actual picked center. Cursor coordinates were
  checked against the center ray and cleared after pointer exit.
- Sidebar/inspector changes preserved camera pose and resized the canvas correctly.
  Five Global View → Activity → Global View cycles removed the prior canvas and
  created exactly one new canvas each time. No normal-use console errors, WebGL
  context-limit warnings or external network requests were observed.
- Actual zoom/home actions passed at **1920×1080, 1440×900, 1366×768, 1024×768,
  768×1024 and 390×844**. Canvas dimensions matched the host, there was no horizontal
  page overflow and each view contained one canvas. Emulated mobile touch drag
  rotated Earth. Real finger gestures and pinch were not separately verified.
- Search input/clear/focus/Escape, settings, reduced motion, disabled layer controls,
  mobile navigation and inspector drawers continued working. Changing settings did
  not recreate the existing canvas. Seven axe scans (desktop/mobile globe, search,
  layers, settings, mobile navigation and inspector) reported zero violations.
- Inspected real desktop/tablet/mobile and error-state screenshots. Reviewed desktop
  and mobile captures are in `docs/screenshots/step-4-*.png`; additional captures
  remain under ignored `.tools/step4-qa`.
- Production preview rendered the real Earth using built assets. Zoom changed
  altitude from 20,000 km to 13,000 km; home restored it. Workers/imagery returned
  200 and there were no console errors. Preview's disconnected backend status is
  expected because preview does not provide the development API proxy.

### Failure-path verification in the browser

- Missing worker file: viewport error, settings usable, retry recovered after removal
  of the test route. No duplicate canvas.
- Missing local imagery: clear warning and plain ellipsoid, camera controls usable;
  retry recovered after imagery was restored.
- Actual `WEBGL_lose_context` test: specific error, telemetry cleared, manual retry
  created a working single canvas. This extension is used in QA only, not production.
- WebGL disabled before startup: understandable contained failure; settings worked.
- Delayed image routes: twelve-second feedback enabled navigation; warning cleared
  automatically when tiles completed. Stalled worker route: fifteen-second timeout,
  then retry successfully recovered. No infinite retry loops.
- Deliberately blocked resources/context loss emitted expected browser diagnostics
  during fault injection; fresh normal-operation checks reported zero errors.

### Performance and limitations

- Final build shell JS: 250.66 kB / 77.93 kB gzip. Lazy Cesium engine JS: 4,236.99 kB /
  1,137.86 kB gzip. CSS: 24.25 + 24.43 kB (5.56 + 5.49 kB gzip). Static Cesium assets
  add roughly 6.7 MiB. Vite's >500 kB warning remains visible, not suppressed.
- One post-recovery, one-second idle DevTools sample measured about 0.087 main-thread
  task seconds, 31.6 MiB used JS heap and 446 DOM nodes. This is a limited observation,
  not an FPS, sustained GPU-memory, leak-free or RTX 4050 benchmark.
- Bundled Natural Earth is a coarse level-0–2 reference basemap. No street-detail,
  real terrain relief or buildings are supplied. Optional ion account imagery has
  not been authenticated/tested with real credentials and is not required for core use.
- Browser verification covers Chromium/Intel UHD. Firefox, WebKit, real mobile
  hardware, screen-reader operation and full accessibility compliance are unverified.
- Root-path deployment is supported; hosting under an arbitrary URL prefix requires
  asset-path configuration. Production must retain `/cesium` files and configure its
  own same-origin `/api` routing.
- Navigating away from Global View intentionally destroys the renderer; returning
  starts at home. Surrounding panel/preference changes preserve the active camera.
- Existing ESLint deprecation and two backend TestClient warnings remain unchanged.
  Remote CI is not claimed; nothing has been pushed. QA servers were stopped before
  the final clean-install verification; unrelated listeners were left untouched.

Step 4 is complete in the verified scope. Step 5, geographic search, is next and
has **not started**. No tracking feeds, search providers or AI were implemented.

### Step 4 local history

- `9f1ef2b`: verified Cesium integration, local assets, controls, telemetry and tests.
- A separate documentation commit records these results and the reviewed globe
  screenshots. No earlier history was rewritten and nothing was pushed.


## Step 5 ? Geographic search and navigation

Implemented offline decimal coordinate validation and search, Cesium fly-to and
a labelled selected-location marker, reduced-motion transitions, recent selections,
persistent saved locations with removal, keyboard-accessible search, and explicit
loading, empty, error and cancellation states. The globe stays mounted across
sections so an offline bookmark can navigate without reloading Cesium assets.

The optional FastAPI OpenCage adapter keeps the key server-side, validates queries,
normalizes responses, uses timeouts, bounds an in-memory cache, spaces upstream
requests and enforces a per-process daily ceiling. OpenCage's free trial is for
development/testing only. No key is required for coordinate search. Account-wide
limits remain enforced by OpenCage; the local counter resets on restart and is not
shared across workers or other applications. A production provider and shared
quota controls remain future work. Attribution is shown in search.

Verification on Windows, 2026-11-15:

- Frontend lint, typecheck and formatting check passed; 80 Vitest tests passed.
- Backend Ruff lint and formatting checks passed; 21 pytest tests passed, including
  mocked provider configuration, caching, validation and failure paths. Two
  existing Starlette/AnyIO deprecation warnings remain.
- Frontend production build passed; the existing large Cesium chunk warning remains.
- Chromium desktop at 1440px loaded Cesium, went offline, navigated to coordinates,
  displayed a marker, and used recents and a saved location without reloading the
  globe. With connectivity restored, unconfigured place search showed its clear
  error. Chromium at 390px also navigated offline with no document overflow.
- No live OpenCage request or credentialed provider response was verified; tests
  mock provider calls. Uncached imagery can be unavailable offline. Browser checks
  do not establish screen-reader or cross-browser coverage.

Step 5 is complete within the credential-independent development scope. No Step 6
work or GitHub push was performed.

## Step 6 - Backend data architecture and intelligence foundation (2026-11-15)

Implemented the validated Pydantic common object model for aircraft, satellite,
maritime, seismic and weather categories, with finite numeric fields, coordinate
bounds, UTC-aware observation timestamps, normalized longitude and bounded metadata.
Ingestion timestamps are separate. Added the async provider protocol, safe structured
errors and an opt-in deterministic, explicitly synthetic fixture provider. No live
tracking provider, credential, external data license or startup request is required.

Explicit ingestion deduplicates by source/category/ID, chooses the newest observation
(with deterministic JSON tie-breaking), skips invalid records, handles empty success,
and retains the last successful snapshot on provider failure. The bounded per-process
cache has configurable TTL, copy-isolated reads, refresh serialization/coalescing,
cooldowns, per-attempt/total deadlines, bounded transient retry/backoff, Retry-After
cooldown and cancellation. It is neither durable nor shared across workers.

Added typed GET objects/sources and POST refresh under /api/v1/intelligence, category
and result-limit validation, freshness/source metadata and safe failure responses.
Default mode returns an honest unconfigured empty snapshot. Refresh accepts no
upstream URL or provider input and only invokes the server-configured fixture;
future external providers require deployment authentication/access-control review.
The Vite proxy preserves versioned routes and existing health/geocoding routing.

Frontend types and cancellable API requests feed a small status view in the existing
Layers dialog. It distinguishes loading, unconfigured, demo, fresh ingestion, stale,
empty and provider/API errors, with manual checks/demo refresh and no polling or globe
tracking markers. Browser QA found focus loss from disabling an active refresh
button; aria-disabled with guarded activation fixes it and has a regression test.
README and .env.example document contracts, units, configuration and extension steps.
No dependencies or launch defaults changed.

Actual verification:

- Frontend lint, strict typecheck and format check passed on final UI code.
- Complete frontend suite passed: 87 tests in 12 files. After the focus fix, all
  8 affected intelligence tests passed (one additional focus regression test).
- Final production build passed: 1,689 modules. Existing Cesium >500 kB warning remains.
- Backend Ruff lint and format checks passed; complete pytest passed: 39 tests.
  Two existing Starlette/AnyIO deprecation warnings remain, unsuppressed.
- Deterministic tests cover schema rejection/normalization, duplicates, partial and
  all-invalid batches, bounded payload count, empty snapshots, TTL expiry, concurrent
  refresh, stale-on-error, authentication failures, transient retry, Retry-After,
  timeouts, cancellation, cooldown, API contracts/filtering and configuration.
  Frontend tests cover status labels, loading/empty/stale/errors, API failures,
  cancellation and repeat-activation/focus behavior. No automated external calls.
- Real backend started on the existing 8002 override with demo enabled. Real Vite
  started on 5173 with ATLAS_API_TARGET matching; proxied health and intelligence
  GET/refresh succeeded. A separate real backend startup with fixture configuration
  removed returned an empty unconfigured snapshot. Unrelated 8001 listener untouched.
- Playwright 1.65.1 Chromium checks passed at 1440x900, 1366x768 and 390x844: source
  labels, demo refresh, dialog Tab containment/Escape and no page overflow. Existing
  coordinate search selected 12.34,56.78 and globe Home remained functional.
  Desktop/mobile screenshots were visually reviewed; normal browser console reported
  zero errors. Owned browser and QA servers were stopped.
- Git whitespace/diff review passed. Local QA artifacts remain ignored. Initial
  esbuild sandbox filesystem restriction was resolved with elevated test execution;
  no warnings were hidden. Git used a command-scoped safe-directory exception for
  the sandbox-owned repository, without changing global Git configuration.

Limits: only synthetic demo data is implemented; fixture observation time is fixed
and freshness means ingestion age. Source status reflects manual checks; no live
provider, public ingestion authentication, distributed quotas, persistent storage,
background polling, tracking markers or Step 7 features are supplied. Browser QA
covers Chromium only; no production-preview, cross-browser, remote-CI or credentialed
provider verification is claimed. The frontend 25-second deadline can precede a
custom backend timeout. Existing OpenCage behavior/tests remain intact; no real
OpenCage request was made.

Step 6 is complete in this scope and ready for Step 7 planning only. No GitHub push
or aircraft tracking was performed. Local history starts with 2f3eba0 (validated
backend foundation), followed by verified UI/regression and documentation commits.

## Step 7 - Aircraft observations and aviation layer (2026-11-15)

Started on clean `main` at `f6d0676`; inspected AGENTS, relevant README/progress,
Step 6 schema/provider/cache/API, globe lifecycle, Layers, Inspector and tests.
Preserved the existing architecture, health/geocoding APIs, search, bookmarks,
dashboard design, launch ports and history. No satellite work or GitHub push.

Implemented:

- Opt-in asynchronous OpenSky OAuth2 adapter through the existing Provider protocol
  and single ingestion cache. Published OpenSky API/terms and ADS-B Exchange's
  commercial alternative were checked. OpenSky requires suitable written permission
  for operational use; credentials alone do not authorize redistribution. Live mode
  requires explicit license confirmation, credentials and server-configured bounds.
- Validated optional aircraft details: stable ICAO24, callsign, country allocation,
  ground status, geometric/barometric metres and vertical rate in m/s. Common speed
  remains ground m/s and heading is true track clockwise from north. Registration and
  type remain unavailable where not supplied. Position timestamps normalize to UTC;
  missing positions, non-finite values, future positions and malformed records reject.
- Bounding-box validation, maximum 25 square degrees/10-degree spans, antimeridian
  splitting, response-size/batch bounds, partial rejection, deterministic deduplication,
  retained snapshots on failure, safe errors, cancellation and provider cooldowns.
  Live cycles are at least 60 seconds apart, with no in-cycle retries; local daily
  credits default to 100 and account for each split request. Refresh is local-only
  and rejects cross-site requests. Existing fixture provider retains its weather
  record and adds four deterministic, explicitly synthetic aircraft.
- Reusable Cesium billboards updated in place with batched entity notifications,
  track orientation, unknown-heading diamond, selected/stale colors and owned-resource
  cleanup. Existing camera/viewer remains intact. Picking searches beneath overlapping
  location markers, a real-browser defect found and corrected during verification.
- Existing Inspector handles selection, updated observations, missing optional fields,
  UTC observation time, source/demo attribution, stale state and disappeared/expired
  selections. Accessible aircraft list provides keyboard selection and camera navigation.
  Existing Layers supports visibility, manual cache checks and provider refresh,
  callsign/altitude/ground filters, validated ranges and actual visible/retained counts.
- No network polling. Disabled layer aborts browser requests and removes entities.
  While enabled, a 15-second local clock distinguishes observation age from ingestion
  freshness: 60 seconds stale, five minutes live expiry. Successful snapshots remove
  disappeared aircraft immediately; fixed demo observations stay visible and stale.
- Promoted the already locked/test-installed `httpx==0.28.1` to runtime requirements
  for cancellable async HTTP. No frontend dependency or unrelated package upgrades.
  README and .env.example document access, quota/coverage restrictions and configuration.

Verification actually executed:

- Targeted backend adapter/ingestion tests passed (48). Final full backend suite:
  **69 pytest tests passed**, Ruff lint/format passed (17 files), `pip check` passed.
  Tests mock OpenSky HTTP and cover normalization, missing fields, invalid values,
  duplicates/partial batches, stale retained snapshots, auth/provider/rate-limit failures,
  daily quota, geographic bounds/antimeridian and opt-in/restricted-refresh configuration.
- Targeted frontend tests passed (19). Final full frontend: lint, strict typecheck,
  format check, **94 Vitest tests in 15 files**, and production build passed. Tests cover
  real Cesium entity properties/reuse/heading/removal with a 500-entity synthetic batch,
  local filters, observation expiry, demo/live labels, selected Inspector updates and
  disappearance, duplicate activation, refresh cancellation on disable and unmount.
  Final review found that re-enabling a long-disabled layer could briefly reuse its
  old clock. Toggle now updates age immediately; seven affected tests passed after
  the fix, including an additional regression (95 tests now defined). Lint, typecheck
  and production build were rerun for that change; the full suite was not repeated.
- Browser verification used existing Playwright 1.65.1 and real installed Chromium,
  local demo backend on 8002 and Vite on 5173 with matching API target. Real Cesium
  showed four demo aircraft. Actual projected marker click opened Inspector, including
  with a colocated location marker. Fixture altitude/speed/stale labels, callsign,
  altitude and ground filters, visibility cleanup and keyboard dialog focus passed at
  **1440x900, 1366x768 and 390x844**. No page overflow, duplicate canvases or normal-use
  console errors. Home and zoom changed actual camera altitude. Reviewed desktop and
  mobile screenshots show usable Layers and Inspector; captures remain ignored in .tools.
- Real manual refresh updated last-success time and snapshot freshness; immediate
  repeat showed cooldown while retaining observations. The deliberately induced HTTP
  429 emitted the expected browser resource diagnostic (not a normal-use error).
- Real-browser synthetic-batch render/update/cleanup smoke verification supplements
  the 500-entity unit check: 500 objects rendered, updated in place and removed, with
  zero console errors. This is not an FPS, sustained memory or RTX 4050 benchmark.
- esbuild could not traverse sandbox parent directories; affected tests/build ran with
  approved elevated execution. Git required an ownership exception scoped to individual
  commands; no global Git configuration changed. No dependencies were reinstalled.
- Owned QA browser sessions and both development servers were stopped; unrelated
  listeners were left untouched. Git diff/whitespace review passed.

Limits: no credentialed OpenSky call, provider agreement, real traffic response,
production-preview, remote CI, cross-browser, physical mobile or screen-reader testing
is claimed. Coverage is a fixed server area, not global or camera-driven. Data may be
delayed/incomplete; no route inference or motion extrapolation. Unknown height plots
on the ellipsoid; barometric fallback is approximate. Local cache/quota state resets
on restart and is not shared across workers. Public deployment requires an authenticated
gateway, shared limits and provider-approved disclosure; do not expose the development
API/proxy publicly. Browser cancellation cannot guarantee cancellation of server work
already accepted. Existing large Cesium build warning and two upstream backend test
deprecations remain unsuppressed.

Local implementation commits: `b9963bb` (backend adapter/schema/API/tests), `df781f0`
(globe, Inspector, filters, state/cancellation and frontend tests), `6e87a51`
(immediate expiry on layer re-enable and regression). A separate final
documentation commit records configuration and actual verification. Step 7 is complete
in the credential-independent scope; Step 8 is ready for planning only and has not begun.

## Step 8 - Satellite tracking and orbital predictions (2026-11-15)

Started on clean `main` at `322831b`. Preserved Steps 1–7, dashboard layout,
Cesium module boundaries, existing APIs, aircraft behavior and development ports.
No maritime implementation, GitHub push or history rewriting.

Implemented:

- Independent satellite adapter implements the Step 6 provider contract and uses
  its ingestion service, validated intelligence model and source-status contracts.
  Dedicated `/api/v1/intelligence/satellites/objects`, `/refresh` and `/{id}/track`
  routes keep local propagation separate from manual element retrieval. GET routes
  never contact CelesTrak. Live refresh uses the existing localhost/cross-site guard.
- Reviewed current CelesTrak GP formats and usage policy (updated Nov 12). Only the
  documented STATIONS group JSON query is enabled. Retained catalog defaults to 50,
  hard maximum 100, stable nine-digit NORAD IDs; group membership supplies Stations
  category without inferring missions/status. Partial rejection and newest-epoch
  deduplication, explicit unavailable states and CelesTrak attribution are implemented.
- Two-hour persistent guard and element cache survive restart. No startup download,
  redirects or retries; bounded 10-second HTTP timeout and 2 MB payload. Non-200
  responses persist a halt for human investigation; failures retain usable elements.
  Corrupt cache guards halt safely. One live process is supported; shared/multiple
  workers require a shared cache and rate guard. No private credentials involved.
- Pinned `sgp4==2.27` in requirements/lock; installed its Windows wheel in the existing
  CPython 3.12 venv. Vallado SGP4 uses WGS72 gravity. UTC split Julian dates and TEME
  positions convert through GMST-rotated PEF to iterative WGS84 geodetic coordinates.
  UTC approximates UT1 and polar motion is omitted. Velocity is inertial magnitude.
  The library's internal identifier ceiling is isolated from external nine-digit IDs.
- Explicit satellite details distinguish epoch, signed element age and propagation
  time. The shared `observed_at` field is compatibility-only for these predictions.
  Elements older than three days are stale; older than 14 days, over one hour ahead,
  decayed positions and SGP4 errors do not produce markers. Retrieval age is separate.
- Reusable magenta Cesium point entities, yellow selection, picking, bounded camera
  focus and reduced-motion handling; no continuous following or viewer recreation.
  Local name/NORAD/category filters show actual visible/calculated counts. Existing
  Layers, satellite sidebar entry and Inspector expose fields, UTC times, source,
  freshness, focus and optional dashed future surface projection.
- Server propagation runs off the event loop; browser requests positions every ten
  seconds only while enabled and the globe/tab is visible. Requests/timers abort
  on disable/unmount. Obsolete/error positions hide; selection survives updates and
  filters where possible. Aircraft and geographic search remain independent.
- Selected tracks predict 90 minutes with 60-second samples (91 maximum), refresh
  once per minute and split at the antimeridian. Tracks clear with changed/hidden
  selection and disabled layers. One historical Vanguard reference OMM provides an
  explicitly DEMO simulated 2020 clock; it never substitutes for a live failure.

Actual verification (Windows Node 22.19.0, CPython 3.12.16):

- Final frontend lint, strict typecheck, Prettier check and production build passed;
  **105 Vitest tests in 17 files passed**. The full first run caught an SSR `document`
  access in the new visibility hook; it was fixed and the complete suite then passed.
  Coverage includes real Cesium entity reuse/positions, selection, 100-object batches,
  antimeridian segmentation, tracks, filters, Inspector updates, API validation,
  stale/error states, cancellation, hidden tabs, workspace pause and camera planning.
  Final review additionally guarded the clock before the first resumed-tab response
  and against backwards clock changes. All 22 affected App/dashboard/satellite tests
  passed after this fix (106 tests now defined); lint/typecheck, affected Prettier
  checks and production build passed again. The full suite was not repeated.
- Final backend Ruff lint and formatting passed (21 files); **97 pytest tests passed**,
  including 28 new satellite cases. `pip check` passed. Tests mock upstream HTTP and
  cover invalid OMM/numbers/frames, nine-digit IDs, UTC/age, SGP4 failures/expiry,
  partial catalogs, caching/restart, HTTP halt statuses, timeouts, malformed/oversized
  payloads, retained elements, catalog limits, routes, demo and local refresh security.
- Numerical evidence: Vallado 00005 published TEME reference vectors at t=0 and
  t=360 minutes agree within 0.00002 km and 0.00000002 km/s. Analytically constructed
  J2000 GMST/WGS84 ellipsoid and polar cases test rotation and geodetic conversion.
  This establishes implementation regression evidence, not real-world orbit accuracy.
- **One real guarded CelesTrak retrieval succeeded**, 17 stations-group elements,
  zero rejected and 17 propagated positions. No second download was needed. The
  ignored local cache/guard remains retained. No independent measured ephemeris or
  live catalog browser run is claimed; Chromium UI checks used the historical demo.
- Real installed Chromium/Playwright 1.65.1 at **1440x900, 1366x768 and 390x844**:
  above-Earth positions, actual projected marker click, Inspector time/position
  updates, name/ID filters, available category control, ground-track render/clear,
  visibility, camera focus, aircraft coexistence, dialog keyboard focus and Escape,
  no document overflow and zero normal-operation console errors. Desktop and mobile
  screenshots were inspected; artifacts stay ignored under `.tools`.
- Final focused Chromium check verified the satellite sidebar control, historical
  freshness wording, no requests in Activity, one request on return and none after
  disabling. Unit tests additionally verify hidden-tab pausing and pending aborts.
- Browser 100-marker create/update/destroy smoke: approximately 1.2 ms / 0.6 ms for
  entity mutation in that run, all entities reused and zero leftovers. This excludes
  sustained GPU rendering and is not an FPS, memory-leak or RTX 4050 benchmark.
- Production shell JS 276.60 kB / 85.42 kB gzip; lazy Cesium engine 4,242.34 kB /
  1,139.70 kB gzip. Existing >500 kB chunk warning and two upstream backend test
  deprecations remain visible. No warnings were suppressed or unrelated upgrades made.
- esbuild tests/build required approved execution beyond the filesystem sandbox;
  Git used command-scoped ownership exceptions. No global settings changed. Owned
  Chromium sessions and QA servers on 5173/8002 were closed; those ports no longer
  listen. Unrelated processes were untouched. Diff/whitespace review passed.

Limits: stations-only coverage; approximate Earth-fixed frame without EOP corrections
(can add hundreds of metres of rotation error), uncertain source elements/maneuvers,
coarse sampled ground tracks with antimeridian gaps, no durable/distributed provider
coordination and no browser-only offline propagation. Backend connectivity remains
necessary. Public deployment still requires an authenticated gateway, shared quotas
and review of provider use/redistribution terms. No production-preview, remote-CI,
cross-browser, physical mobile or screen-reader verification is claimed.

Implementation commits: `5e14801` (models, propagation, provider/cache and reference
cases), `f72717a` (Cesium, controls, Inspector, regression tests and freshness hardening).
`2cc5aa8` hardens resumed-tab position freshness; a final
documentation commit records configuration and this verification. Step 8 is
complete in the documented visualization scope. Step 9 is ready for separate scope
approval only; maritime tracking has not started and nothing was pushed.

## Step 9 - Maritime observations and AIS intelligence (2026-11-15)

Started on clean `main` at `bc3a1a1`. Preserved Steps 1–8, existing dashboard and
Cesium boundaries, API contracts, development defaults and Git history. No Step 10
work, database, dependency additions or GitHub push.

Implemented:

- Optional AISHub HTTP adapter through the existing Provider protocol and ingestion
  service. Reviewed AISHub API, contributor eligibility and current terms, and briefly
  evaluated AISStream's server-side WebSocket model. HTTP snapshots fit manual refresh
  without another streaming architecture. AISHub is a contributor service, not assumed
  free global coverage. It allows credited displays but restricts redistribution of
  raw vessel positions/tracks. Live configuration requires server credentials, explicit
  authorized-use confirmation and bounded coverage; no live credentials were present.
- Validated maritime details: nonzero nine-digit MMSI with matching object identity,
  optional vessel name, checksum-validated IMO, callsign, AIS type, COG, true heading,
  navigation status, destination and partial UTC ETA. SOG converts knots to m/s;
  coordinates and numeric values reject non-finite/invalid values. Optional AIS
  sentinels become unavailable, ETA has no invented year and names fall back to MMSI.
- Fixed HTTPS upstream with human JSON, eight-second HTTP timeout, no redirects or
  automatic retries, 2 MB/500-record bounds, partial rejection and deduplication.
  Shared ingestion supplies total deadlines, coalescing/cooldowns and safe errors.
  The provider also guards one request/minute and a configurable local daily allowance
  (default 100); 429 honors bounded Retry-After. Credentials remain backend-only and
  hidden from settings error strings. Upstream exception URLs/messages are not exposed.
- Reused the existing validated geographic bounds (25 square degrees, 10-degree spans).
  Antimeridian queries alternate one half per manual cycle instead of violating the
  account request limit. Recent retained observations combine coverage across cycles;
  configured bounds and this limitation are visible. No camera-driven requests.
- Bounded history attaches to valid provider batches before common latest-record
  deduplication: 500 MMSIs, 60 observations each, two-hour age, deterministic conflicts,
  chronological out-of-order insertion, copy isolation and oldest-vessel eviction.
  The service holds actual latest observed positions up to 30 minutes without
  extrapolation. History is process memory, lazily pruned, not durable or full voyages.
- Dedicated `/api/v1/intelligence/maritime/objects`, `/refresh` and `/{mmsi}/trail`
  reuse the common intelligence schema/status contracts. All maritime routes restrict
  clients/origins to local access, including historical reads. GETs never fetch AIS.
  No arbitrary URLs, credentials, upstream query controls or public export endpoints.
- Six deterministic synthetic demo vessels exercise multiple types, headings, speeds,
  missing fields and five-point historical trails, including an antimeridian crossing.
  Observations have a fixed January 2026 clock and explicit demo labels; no fallback
  after live failures. Final visual review adjusted synthetic sample spacing to
  approximate its reported SOG/course, making the trail useful at normal focus range.
- Reused Cesium billboard entities with a distinct ship shape, heading then COG
  orientation, unknown-orientation circle, selected yellow/stale orange states,
  picking beneath overlapping location markers, batched changes and owned cleanup.
  Selected green historical trails split at longitude wrapping, >10-minute gaps and
  >100 m/s implied jumps; raw observations are preserved and no routes are predicted.
- Existing Inspector displays fields, units, partial UTC ETA, source and observation
  freshness. Selection survives updates and handles hidden/expired/disappeared vessels.
  Existing Layers/sidebar offer manual status/refresh, source/empty/error/demo states,
  name/MMSI/type/speed/status filters, accurate counts and historical-trail toggle.
  Missing values are excluded by active filters. Live attribution is linked near data.
- No maritime network polling. Enabled/visible local age clock runs every 30 seconds,
  stale observations start at five minutes and real markers expire after 30 minutes.
  Disabled layers and unmount abort requests and remove resources; hidden tabs pause
  work, and leaving the globe removes trails. Aircraft/satellite selections clear
  maritime selection and vice versa while preserving the existing renderer/camera.

Verification actually executed (Node 22.19.0, Windows CPython 3.12.16):

- Frontend lint, strict typecheck and Prettier passed. Complete Vitest suite passed:
  **116 tests in 20 files**. Production build passed (1,705 modules). Tests cover
  maritime filters/unknown values, MMSI/API validation, chronological trail validation,
  Inspector updates, disappeared selection, live/demo labels, pending aborts, no
  automatic polling, marker placement/orientation/reuse, gap/wrapping splits, cleanup
  and real Cesium aircraft/satellite/vessel coexistence with a 500-vessel batch.
  Final review corrected global feed badges/counts for maritime-only enablement.
  All 22 affected App/dashboard/maritime tests passed afterward (117 now defined),
  with lint/typecheck, affected formatting checks and production build passing again;
  the complete frontend suite was not repeated after that small status correction.
- Complete backend Ruff lint and format checks passed (26 files); **129 pytest tests
  passed**, including 32 new maritime cases. After the final demo-spacing adjustment,
  **33 affected maritime tests passed** (130 now defined); affected Ruff lint/format
  checks passed. The full backend suite was not repeated after the fixture adjustment.
  Coverage includes MMSI/IMO/ETA, units/sentinels, invalid/missing records, duplicates,
  conflicts/out-of-order times, count/age/identity bounds, provider errors/authentication,
  quotas/Retry-After, payload/format limits, cancellation, history retention, geographic
  splitting, local API security, demo/off modes and configuration validation. HTTP is
  mocked; automated tests need no credentials or external services.
- Existing two Starlette/AnyIO deprecations remain visible. The later elevated targeted
  pytest run additionally emitted a Windows cache-write permission warning; all tests
  passed. No warning was suppressed. No dependencies were reinstalled or upgraded.
- Real installed Chromium/Playwright 1.65.1, Vite 5173 and demo backend 8002: actual
  projected marker click (including colocated location marker), correct Inspector
  speed/heading/source/times, all local filters, status check and successful refresh,
  normal and two-segment antimeridian trails, toggle/selection cleanup, keyboard focus
  and Escape, and usable **1440x900, 1366x768, 390x844** layouts without page overflow.
  Four aircraft and one satellite coexisted and survived vessel cleanup. No maritime
  requests occurred during an 11-second disabled-layer check. Normal-use console/page
  errors were zero. UI tests additionally mock changing observations and provider errors.
- Desktop/mobile screenshots were inspected. The final adjusted synthetic trail was
  inspected after Cesium's asynchronous geometry finished and was visibly rendered.
  The owned backend was restarted to load the changed fixture when Windows hot reload
  retained the old process. QA artifacts remain ignored under `.tools`.
- Bounded real-browser entity mutation smoke: 500 synthetic vessels created in about
  **5.0 ms**, updated in about **5.1 ms**, all entities reused and no owned entities
  left after cleanup. This excludes sustained GPU rendering and is not an FPS, memory
  leak, hardware comparison or RTX 4050 benchmark.
- Final build shell JS 290.19 kB / 88.71 kB gzip; lazy Cesium engine 4,244.56 kB /
  1,140.41 kB gzip. Existing >500 kB chunk warning remains. No production-preview,
  remote-CI, cross-browser, physical-mobile or screen-reader verification is claimed.
- Live AIS access remains **unverified**: no eligible credential/permission was
  available and no AISHub data request was attempted. This milestone supplies an
  optional mocked adapter and a credential-independent demonstration layer.
- esbuild/browser/build and Git operations used approved execution where required;
  Git ownership exceptions were command-scoped, without global settings changes.
  Owned QA Chromium sessions and servers were closed; unrelated processes untouched.
  Diff/whitespace review passed; generated assets, local caches and QA files stay ignored.

Limits: manual sampled observations and volunteer coverage can be delayed, incomplete,
incorrect or spoofed. MMSI is not permanent physical identity; static/voyage fields
can be missing or crew-entered. ETA has no year. History is bounded in memory and
cannot recover unseen observations or complete routes. Gaps also reflect age/count
limits; line connections are not verified traveled paths. Quotas reset on process
restart and are not shared across workers/other account clients; coordinate account
usage and do not restart to bypass provider limits. Public deployment still needs
provider-use approval, authenticated routing and shared limits. Not for navigation.

Local implementation commits: `8af5530` (models, optional provider, history/API and
backend tests), `560290d` (vessel visualization, Inspector/controls, trails, regressions
and useful synthetic history). `9fcec83` corrects global maritime feed status.
A final documentation commit records setup and actual
verification. Step 9 is complete in the credential-independent scope. Ready for
Step 10 scoping only; Step 10 has not started and nothing was pushed.

## Step 10 - Weather and environmental intelligence (2026-11-15)

Started on clean `main` at `516a284`. Preserved Steps 1-9, dashboard structure,
Cesium boundaries, API behavior and development ports. No dependencies added,
Step 11 implementation, Git history rewriting or GitHub push.

Implemented:

- Reviewed official Open-Meteo Forecast API documentation, terms and pricing.
  Optional free non-commercial endpoint requires explicit server-side confirmation;
  default is off. Linked provider/CC BY 4.0 attribution accompanies weather. Paid
  commercial access requires separate agreement/endpoint integration, not assumed
  permitted by the open-data license. README records deployment restrictions.
- Weather-specific typed models in the existing intelligence package retain finite
  coordinates/values, explicit units, missing values, UTC validity/retrieval times,
  model-current semantics and reported aggregation interval. Supports temperature,
  feels-like, humidity, wind/direction/gusts, surface pressure, precipitation, cloud
  cover and WMO conditions. No station observations, historical products or invented
  model initialization/forecast lead time.
- Local-only POST weather query accepts validated coordinates and a regional flag.
  Uses existing provider error/cooldown contracts and local access guard. Query-keyed
  caching is separate from the fixed object-feed snapshot because weather is requested
  by location: 32 entries, ten-minute success/empty TTL, one-minute error TTL, shared
  lock/coalescing, one batch/minute and conservative 180 accounted calls/day. Fixed
  HTTPS upstream, no redirects/retries/keys, bounded payloads/timeouts and Retry-After
  cooldown; no automatic polling or fallback to demo after failure. Limits are local
  process memory, not a distributed deployment solution.
- Existing Layers/sidebar and Inspector support geographic search and explicit
  coordinates, source/loading/empty/error states, temperature toggle, local opacity,
  cache-respecting refresh, UTC times and clear synthetic labels. Explicit weather
  selection opens weather details; entity picking preserves aircraft/satellite/vessel
  inspection. Weather-only global status badges/counts are accurate.
- Truthful nine-point regional visualization samples offsets of one degree around
  selection, clips poles and wraps the antimeridian. Actual returned model grid
  coordinates drive reusable Cesium ellipse symbols. Circles are sample symbols,
  not areal coverage; no interpolation or global raster claim. Persistent globe and
  Layers legends show units, fixed color scale, coverage/method, source and validity.
- Cache TTL and source age are independent: over 90 minutes is stale; future validity
  is labeled separately. Age clock pauses when hidden and recalculates immediately
  on return/enable. Requests cancel on disable/location changes/hidden workspaces.
  Overlay removal preserves other entities; hiding/re-showing samples reuses data
  without a request. New locations request one sample unless overlay is enabled.
- Deterministic bounded demo provides normal historical, empty, older stale and
  provider-error scenarios. Never presented as live data; no credentials/network
  needed by tests. README and `.env.example` document setup and limitations.

Actual verification (Node 22.19.0, standard Windows CPython 3.12.16):

- Full backend Ruff lint/format checks passed (29 files); **154 pytest tests passed**,
  including 24 weather cases. Tests cover schema/finite values, units, UTC, missing
  values, parsing, interval, caching/coalescing/eviction/expiry, quotas/cooldowns,
  bounded bad payloads/timeouts/statuses, API validation/security and demo scenarios.
  Final methodology wording passed affected Ruff checks. Two existing upstream
  Starlette/AnyIO deprecations remain visible and unsuppressed.
- Full frontend lint, strict typecheck, formatting and production build passed.
  Initial full suite found an obsolete expectation that Weather remained disabled;
  corrected it and reran affected checks, then **123 tests in 22 files passed** in
  the complete suite. Final review added immediate resumed-tab freshness handling:
  all **six affected weather tests passed** afterward (124 total tests now defined),
  with lint/typecheck, affected formatting and production build passing again. The
  complete suite was not repeated after this final small clock fix. Tests also cover
  Inspector states/units, demo/live labels, cancellation, no fetch on overlay hide,
  local opacity, geographic positions, real Cesium entity reuse and layer coexistence.
- **One bounded real Open-Meteo location query succeeded**: one valid model-current
  point at 47 N, 8 E, validity 2026-11-15 05:30 UTC, temperature 5.0 C. An initial
  sandbox attempt could not connect; approved network execution succeeded. No live
  regional batch or commercial endpoint was tested. Automated tests mock upstream.
- Installed Chromium/Playwright QA at **1440x900, 1366x768 and 390x844** verified
  weather toggles, demo loading, nine sample entities/visible symbols, legend/units,
  opacity, Inspector, search-to-weather, antimeridian coordinates, stale/provider
  error states, aircraft/satellite/maritime coexistence, cleanup, focus/Escape and
  absence of document overflow. Final focused pass verified persistent legend,
  coverage wording, status badges, interval, mobile Inspector and no requests when
  hiding/re-showing samples. Zero console/page errors in normal operation. The final
  immediate resumed-tab clock adjustment has unit evidence, not an additional
  browser run. Desktop/mobile screenshots were inspected; artifacts remain ignored.
- Nine-sample browser entity smoke measured about **0.5 ms create / 0.1 ms update**
  in one run, reused entities and zero owned leftovers after cleanup. This excludes
  sustained rendering/GPU work; no FPS, hardware benchmark or memory-leak claim.
- Final shell JS 300.04 kB / 91.61 kB gzip; lazy Cesium 4,245.34 kB / 1,140.62 kB gzip.
  Existing >500 kB chunk warning remains. No production-preview, remote CI,
  cross-browser, physical-mobile or screen-reader testing is claimed.
- Diff/whitespace review passed. Owned Chromium sessions and QA servers on 5173/8002
  were closed, with no remaining listeners on those ports; unrelated processes were
  untouched. Sandbox exceptions were scoped to tool execution and Git ownership
  exceptions were command-scoped. No generated assets, caches or QA files committed.

Limits: sparse regional model samples do not resolve weather between points; model
resolution and accuracy vary. No global continuous heatmap, historical observations,
hourly forecasts, severe-weather alerts or commercial endpoint. Conservative refresh
limits can require waiting before a different uncached location/overlay query. Public
hosting requires provider review, authenticated routing and shared quota coordination.
Browser cancellation cannot recall work already accepted by the server.

Implementation commits: `92518f0` (backend models/query adapter/cache/API and tests),
`9b0d111` (Cesium/UI/Inspector, regression tests and interval/freshness safeguards).
A final documentation commit records setup and actual verification. Step 10 is
complete in the explicitly permitted bounded sampled-visualization scope. Step 11
is ready for separate scoping only; earthquake monitoring has not started and
nothing was pushed.

## Step 11 - Earthquake and seismic intelligence (2026-11-15)

Started on clean `main` at `5139a57`. Preserved Steps 1-10, dashboard layout,
development defaults and Git history. No dependencies added, Step 12 timeline
implementation, GitHub push or history rewriting.

Implemented:

- Reviewed official USGS catalog API, GeoJSON summaries, minute feed updates,
  timestamp/magnitude/depth fields and USGS credit policy. Fixed HTTPS catalog
  queries fetch only the explicitly selected 1-, 7- or 30-day occurrence window,
  latest 1000 records, earthquake type and deleted-event status. Summary feeds are
  preferred by USGS where possible; bounded catalog queries provide this milestone's
  hard result limit. Linked USGS credit is displayed without logo/endorsement claims.
- Dedicated typed seismic events preserve stable ID, finite coordinates/magnitude,
  magnitude type, signed km depth, optional place, UTC occurrence and revision times,
  source/status, constrained official detail URL, tsunami flag, felt count and
  significance. Unsafe optional URLs are discarded. Latest revisions win duplicates;
  newest tombstones and IDs absent from a successful bounded snapshot remove events.
  Older returned revisions do not replace newer cached details for retained IDs.
- Reused the existing ingestion cache/resilience cycle through a snapshot-type
  parameter and record-normalization hook; the existing object-feed implementation
  remains the default. Three fixed seismic window snapshots share a global USGS
  one-request/minute guard. Five-minute cache TTL, existing coalescing/deadlines,
  eight-second HTTP phase timeouts, 2 MB/1000-record bounds, no redirects/retries and
  bounded Retry-After handling. Empty HTTP 204 is an empty catalog with unavailable
  generation time, not fabricated provider metadata. Failures retain previous data
  with stale/error status; no demo fallback or startup download.
- Versioned `/api/v1/seismic/events`, `/sources` and local-only POST `/refresh` expose
  typed responses, counts, source status, UTC retrieval/generation times, window
  bounds, stale flag and result-cap warning. Read filters validate magnitude/depth,
  complete geographic bounds including longitude wrapping, place/ID and result limit.
  Reads never contact USGS; no arbitrary upstream query or URL is accepted.
- Existing Layers/sidebar, global status and Inspector support visibility, manual
  refresh, 24-hour/7-day/30-day controls, local numeric/place/region filters and
  bounded keyboard event lists. Window changes request only the selected window;
  keystrokes do not fetch. Selection survives revisions/filters, removed events get
  an explicit message, and entity/weather inspection remains available. Timestamped
  earthquake events do not use aircraft-style expiry, motion or extrapolation.
- Independent Cesium CustomDataSource renders reusable epicenter points: diameter
  6+2*magnitude clamped to 6-24 px, 7 px unknown, four-pixel selected enlargement.
  Blue below 3, amber below 5, red at least 5, gray unknown and yellow selection.
  Symbol size is not physical impact extent; magnitude types remain explicit.
- Cesium's supported clustering groups screen-near points above 80 km camera height,
  35 px range, minimum three members. Cyan symbols show actual counts, never summed
  magnitude; cluster click zooms into members. Selected events stay separate and are
  excluded from counts. Real-browser overlap testing found an individual could
  intercept a cluster click: cluster-first drill picking fixes this, with regression
  coverage. Count labels have separated placement and contrasting outlines.
- Hidden tabs/workspaces pause the age clock, abort requests and remove seismic
  resources; disabling clears selection. Source generation age (15 minutes), cache
  TTL and request errors govern source freshness independently of event occurrence
  age. Synthetic demo uses a fixed January 31, 2026 clock, varied event fields,
  signed/missing depth, dateline/region examples, 36 dense events and revision/deletion
  examples. Empty/stale/error scenarios are explicit, never real earthquakes.

Verification actually executed (Node 22.19.0, standard Windows CPython 3.12.16):

- Full backend Ruff lint/format checks passed (33 files); **187 pytest tests passed**,
  including **33 seismic cases**. Shared ingestion refactor additionally passed 79
  affected intelligence/satellite/maritime tests during implementation. Coverage
  includes schema/GeoJSON/units/timestamps, missing/bad records, revisions/deletions,
  duplicate order, cache/coalescing/TTL, HTTP failures/timeouts/size/204, quota guards,
  API filters/windows/wrapped bounds/security, demo configuration and stale retention.
  All automated external HTTP is mocked; credentials/network are unnecessary.
- Full frontend lint, strict typecheck, formatting and production build passed;
  **134 tests in 25 files passed** in the complete suite. Final review added a guard
  against pending data-source attachment completing after its parent collection is
  destroyed; all **13 affected globe/renderer tests passed** afterward. Readable
  numeric error labels then passed all three affected seismic utility tests. Final
  full lint and production build passed, with affected formatting checks. The full
  frontend suite was not repeated after these two small final changes. Tests cover
  filters, missing fields, source/cache freshness, safe links, selected-window API
  requests, revised/removed Inspector details, cancellation/hidden work, no polling,
  marker scale/position/reuse, cluster styling/zoom priority and all-layer coexistence.
- **One bounded live USGS 24-hour retrieval succeeded**: 194 parsed events, zero
  rejected, no result cap reached, provider generation 2026-11-15 08:17:21 UTC. No
  second live retrieval, live 7-/30-day catalog or independent seismic accuracy check
  is claimed. Browser verification used synthetic demo data and mocked error states.
- Real installed Chromium via existing Playwright runtime, Vite 5173 and demo backend
  8002 at **1440x900, 1366x768 and 390x844**: rendered points and actual count labels,
  cluster clicks to below 80 km and individual selection by projected marker click,
  Inspector magnitude/type/signed depth/times, local magnitude/depth filters, selected
  7-/30-day requests, visibility/resource cleanup, manual refresh, stale/error state,
  dialog focus/Escape and no document overflow. Coexistence confirmed four aircraft,
  one satellite, six vessels and nine weather samples survive seismic cleanup.
  Zero normal-operation console/page errors. Desktop/mobile screenshots inspected;
  QA artifacts remain ignored under `.tools`. Final pending-parent cleanup guard and
  error wording have automated evidence, not another browser run.
- Bounded browser **1000-event dense smoke**: entity creation about **12.4 ms**,
  update about **6.0 ms**, all entities reused, 1000 members counted in real Cesium
  clusters and zero owned data sources after cleanup. These timings measure entity
  mutation, not clustering/GPU rendering cost, FPS or a hardware/memory-leak benchmark.
- Final shell JS 312.54 kB / 94.91 kB gzip; lazy Cesium engine 4248.59 kB / 1141.67 kB
  gzip. Existing large-chunk warning and two upstream Starlette/AnyIO deprecations
  remain unsuppressed. No remote CI, production-preview, cross-browser, physical
  mobile or screen-reader verification is claimed.
- Diff/whitespace review passed. Owned Chromium sessions and QA servers were closed;
  no listeners remained on 5173/8002. Unrelated applications were untouched. Tool
  execution sandbox exceptions and Git ownership exceptions were scoped per command.
  No generated Cesium/build assets, local environments, caches or QA files committed.

Limits: latest-1000 catalog coverage can omit events, especially in long windows.
Local filters cannot recover omitted records. Initial locations, signed depth,
magnitude/type and event IDs can be revised or removed; no prediction or fabricated
impact estimate is supplied. Tsunami flags are not confirmed tsunami occurrence or
safety clearance. Cache/guards are process-local, not distributed or durable; public
refresh needs authentication and shared quotas. A different uncached window can hit
the shared cooldown. Browser cancellation cannot recall accepted server work.

Implementation commits: `8656924` (models/provider, shared ingestion hook, API and
backend tests), `70ccc8c` (Cesium clustering, selection/Inspector/filters/time controls,
regressions and honest empty-catalog handling). A final documentation commit records
setup and actual verification. Step 11 is complete in the bounded catalog scope.
Step 12 is ready for separate scoping only; no cross-layer timeline was started and
nothing was pushed.


## Step 12 - Intelligence timeline and historical playback (2026-11-15)

Started on clean `main` at `b0e5811`. Preserved Steps 1-11, dashboard structure,
Cesium viewer/camera, development defaults and Git history. No dependencies,
database, Redis, extra data provider, Step 13 work or GitHub push.

Implemented:

- One shared React timeline context: live/historical mode, UTC selection/range,
  available envelope, playback/speed and a monotonic one-second playback clock.
  Accessible slider, pause/play, one-minute steps, 0.5x/1x/2x speeds, bounded UTC
  range editing and selected/trailing earthquake windows. Boundary stop,
  hidden-tab/workspace and reduced-motion pause; listeners/intervals/deadlines and
  superseded requests clean up. Timeline navigation preserves the existing globe.
- Bounded aircraft history hooks into successful existing ingestion, retaining
  original source timestamps, stable source/ICAO identity and separate ingestion
  UTC. Two hours/60 samples per identity/5000 records/8 MiB serialized payload;
  duplicate/out-of-order handling and deterministic conflicts. Existing AIS store
  is reused with no duplicate history, plus a total 8 MiB payload bound.
- Versioned local-only typed history/prediction APIs. Paired aware timestamps,
  ordered ranges at most 30 days, result/byte caps, truncation, source provenance
  and cache freshness/read-time separation. Read-only; never refreshes providers.
  No durable observation archive. See README for exact contracts and semantics.
- All existing layer hooks consume the same selected time. Aircraft/vessels hold
  actual samples for 60/120 seconds, then disappear; no interpolation. AIS trails
  exclude future samples and preserve existing segmentation. Earthquakes use
  occurrence windows and retained latest catalog revisions, with newer snapshot
  removals; no claim about the earlier catalog's contents. Existing filters remain.
- Satellite selected-time SGP4 uses cached elements and explicit epoch/age/prediction
  fields; finite -1 hour/+14 day limits apply even in demo, with elevated-age warning
  after three days. Scrubs debounce 180 ms; no provider download or live poll per
  tick. Pending positions hide while preserving entity allocation, then update in
  place. Failed predictions disappear honestly. Existing ground tracks remain
  live-only and controls explicitly say so in historical mode.
- Weather has no real historical series and is unavailable during playback; never
  reuses current model values. Separate deterministic synthetic timeline contains
  multiple aircraft/vessel observations with gaps, three earthquakes, the unchanged
  reference orbital epoch and a two-minute weather availability example. It works
  with providers off; each enabled layer and Inspector labels synthetic data.
- Inspector shows selected UTC, temporal classification, original timestamps,
  provenance and aircraft ingestion where known. Missing-time selections persist
  with a clear unavailable message. Layer controls disable source refresh in
  history, preserve filters/visibility, and correctly label historical quake windows.
  Mobile camera controls remain scrollable/keyboard-reachable in the shorter globe.

Verification actually executed (Node 22.19.0, Windows CPython 3.12.16):

- Full frontend lint, typecheck, formatting, **145 tests in 27 files**, and production
  build passed. Earlier complete suite exposed a missing server-render guard for
  `document`; fixed it and reran the complete required frontend suite successfully.
  Eleven new timeline/marker tests cover UTC, transitions, bounds/speed/scrubbing,
  source identity, gaps, occurrence windows, Inspector consistency, coalescing,
  cancellation/hidden pause, missing history and marker reuse/cleanup. Existing
  layer suites and all-layer regression tests remain green. Providers are mocked.
- Full backend Ruff lint/format and **200 pytest tests** passed, including 13 new
  timeline/retention/API/demo tests. Existing intelligence/maritime/seismic tests
  also passed during development. Final reference-element caching change passed
  affected Ruff checks and all 13 timeline tests afterward; the full backend suite
  was not repeated for that two-line cache-only change. No live providers contacted.
  Two upstream Starlette/AnyIO deprecation warnings remain unsuppressed.
- Installed Chromium via the existing Playwright runtime at **1440x900, 1366x768,
  390x844** verified panel, scrubbing/steps, play/pause/speed, keyboard slider, live
  restoration, earthquake appearance, aircraft/vessel gaps, satellite movement,
  synthetic weather availability then unavailability, Inspector time/missing-state,
  existing toggles, and no document overflow. Four aircraft, one satellite, six
  vessels and one weather sample initially coexisted; the gap had zero aircraft,
  vessels and weather, then later samples restored aircraft/vessels and three quakes.
  Aircraft and satellite entities reused; camera displacement during scrubbing was
  zero after the explicit locate flight completed. No viewer recreation.
- Focused real-browser playback smoke completed with **zero console/page errors**
  and **zero provider refresh/weather-query calls during historical interaction**.
  The 13 API requests included health/history and bounded local calculations. This
  demonstrates request behavior and resource reuse, not measured GPU/FPS performance
  or a heap/memory-leak benchmark. No GPU-performance claim is made.
- Desktop/mobile screenshots inspected; subsequent focused mobile pass verified
  all camera controls can be reached by focus/scroll, range details open, and a
  reduced-motion change pauses playback, with zero page errors. Final quake-window
  label and mobile sizing changes have automated checks and focused mobile evidence;
  the complete earlier browser flow was not repeated. Final explicit pending-versus-
  unavailable satellite wording passed the full frontend suite afterward, without
  another browser run. Cached demo element reuse is
  covered by the later backend tests, not another browser run.
- Final production shell JS 327.40 kB / 98.99 kB gzip, lazy Cesium 4248.68 kB /
  1141.62 kB gzip. Existing >500 kB chunk warning remains. No production-preview,
  remote CI, cross-browser, physical-mobile or screen-reader verification claimed.
- Diff/whitespace review passed. Generated Cesium/build output, local environments,
  caches and QA artifacts remain ignored. Browser scripts close owned Chromium in
  `finally`; owned Vite/backend QA servers were stopped; unrelated processes untouched.
  Scoped execution approvals and command-only Git ownership exception were used.

Limits: process-local, manually collected observations are incomplete/non-durable;
serialized payload budgets do not measure actual heap overhead. Source occurrence,
observation, retrieval/ingestion, validity and prediction times remain distinct.
Available range is an envelope with gaps, not continuous coverage. Current catalog
revisions cannot reconstruct earlier USGS reporting. Satellites are visualization
predictions, not precise reconstruction; ground tracks remain live-only. Real
historical weather and cross-layer analytics remain outside this milestone.

Implementation commits: `91188bb` (bounded observations/API and backend tests),
`12e2d33` (shared clock, controls, globe/Inspector integration and frontend tests),
`11fc5ca` (reuse parsed reference orbital elements), `dc90c1d` (explicit pending
calculation state). A final documentation commit
records usage, actual verification and limits. Step 12 is complete in this bounded,
credential-independent historical-playback scope. Ready for separate Step 13
scoping; Step 13 has not started and nothing was pushed.

## Step 13 - Cross-layer search and regional analytics (2026-11-15)

Started on clean `main` at `948d6c3`. Preserved Steps 1-12, dashboard architecture,
the existing shared timeline, development defaults and Git history. No dependencies,
new backend endpoints/data store, provider, Step 14 work or GitHub push.

Implemented:

- Typed shared search results preserve category/source/stable identity, selection
  target, coordinates, timestamp meaning, provenance, freshness and synthetic flag.
  Local explicit-submit matching covers aircraft callsign/ICAO24, satellite name/
  NORAD ID, vessel name/MMSI and earthquake place/ID. Partial/case-insensitive search,
  newest-record deduplication, 100-result bound, keyboard buttons, cancellation,
  honest empty/unavailable states and the existing geographic scope coexist.
- Region analytics reuses existing layer contexts and filters; no duplicate source
  store, history model, timeline or ingestion path. Manual validated bounds include
  poles, whole-world local queries and antimeridian wrapping. Two-corner Cesium
  selection uses the shorter longitude span, locks/restores camera inputs, marks
  the first corner, supports Escape/button cancellation, displays a bounded overlay
  and supports reduced-motion focus/clear. Handlers/markers/overlay clean up.
- Compact responsive panel distinguishes total available, matching-filter and
  visible regional counts; visible-only results default with an explicit hidden-
  layer option. No regional records means unavailable coverage. Weather samples
  remain samples, never events or coverage between points. Source status, freshness,
  coverage limits, UTC/window and synthetic labels stay explicit. Fifty results per
  page bound the result DOM. Dialog analysis options reset on reopening; region is
  session-local and retained across dialog transitions.
- Selected-time layer outputs provide observations, occurrence windows, genuine
  weather validity and supported SGP4 predictions. Gaps remain missing; prediction
  pending/error is explicit. Search/analytics selections reuse category Inspector
  and globe focus without switching to live. Retained weather inspection stores
  only selected coordinates and reuses source samples without an upstream query.
- CSV/GeoJSON serializers export the analyzed set with a 1000-record/2 MiB hard
  limit, no silent truncation, safe fixed filenames, coordinate/time validation,
  CSV escaping/formula protection, attribution, source identity, temporal semantics,
  selected-time/window/region and relevant epoch/revision/validity fields. Explicit
  synthetic source allowlist and USGS catalog only. Restricted mixed sets fail
  closed. Reviewed official USGS credit policy, AISHub raw-position restrictions
  and Open-Meteo CC BY terms; README links them and distinguishes the conservative
  real-weather/orbital export hold from an actual redistribution prohibition.

Verification actually executed (Node 22.19.0, Windows CPython 3.12.16):

- Frontend lint, strict typecheck, formatting and production build passed. Full
  test run initially found one obsolete foundation-page assertion saying regional
  investigations were unavailable. Updated that scope assertion; affected static/
  dashboard tests passed, then the complete suite passed: **164 tests / 30 files**.
  Nineteen additional cases cover matching, source/category identity, deduplication,
  scope-switch cancellation/late responses, keyboard navigation, bounds/poles/wrap,
  counts/coverage/filter visibility, timeline gaps/predictions/weather validity,
  Inspector/camera integration, CSV/GeoJSON, limits/licensing and cleanup.
- Full backend Ruff lint/format passed (36 files) and **200 pytest tests passed**.
  Backend behavior/code is unchanged. All automated provider interactions are
  mocked; no live provider calls or credentials used. Existing two upstream
  Starlette/AnyIO deprecation warnings remain unsuppressed.
- Real installed Chromium with owned Vite 5173/demo API 8002 verified local search
  across aircraft, satellite, maritime and seismic categories, existing coordinate
  navigation, category Inspector/time preservation, world-region counts (4 aircraft,
  1 satellite, 6 vessels, 1 weather sample initially; no quake before occurrence),
  gaps and later occurrences, successful CSV and GeoJSON downloads with 12 synthetic
  records, actual two-corner clicks/first marker, camera lock/restore, Escape and
  mobile cancellation, wrapped overlay, polar manual bounds, focus and clear.
- Final focused Chromium checks at **1440x900, 1366x768, 390x844** passed with no
  document overflow or critical console/page errors. Desktop/mobile screenshots
  inspected, including final styled bounds and keyboard-reachable exports. Browser
  testing found and fixed instruction-text interception of globe clicks and Escape
  forwarding its default action to the reopened dialog; regression tests cover
  Escape/camera cleanup. Retained weather selection did not query its provider.
  A mocked real-source OpenSky response verified real classification, aged-record
  freshness, bounded coverage wording and disabled restricted exports. This was
  synthetic browser mocking, not real OpenSky access. No provider/geocoding refresh
  calls occurred during historical search, region and timeline interaction.
- Bounded Chromium local-processing smoke: **4009 synthetic records** (1000 each
  aircraft/satellite/maritime/seismic, 9 weather samples), five correct summaries
  and a 100-result search cap in about **3.8 ms** in one run. This measures filtering
  and summaries only, not React layout, Cesium rendering, GPU, FPS or heap behavior.
- Production shell JS 345.66 kB / 104.94 kB gzip; lazy Cesium 4250.28 kB / 1142.06 kB
  gzip. Existing >500 kB chunk warning remains. No production-preview, remote CI,
  cross-browser, physical-mobile or screen-reader testing is claimed.
- Diff/whitespace review passed. QA scripts closed owned Chromium sessions in
  `finally`; verified Vite/backend QA listeners were stopped and 5173/8002 were
  clear. Unrelated processes were untouched. Command-scoped sandbox/Git ownership
  exceptions were used; generated assets, environments and QA artifacts stay ignored.

Limits: only available cached/retained records can be searched or analyzed; coverage
is incomplete. No global search, fabricated records, interpolation, risk/activity
inference, anomaly analytics or durable region/history store. Real aircraft/vessel/
orbital/weather export paths are disabled; synthetic fixtures and USGS events are
eligible. Generic exports preserve investigation metadata, not every measurement.
No real provider accuracy or redistribution approval is claimed.

Implementation commits: `689472f` (result model, local search, safe serializers and
tests), `4706d9f` (region/globe/timeline/Inspector/export UI and regressions). A final
documentation commit records usage and actual verification. Step 13 is complete
within this bounded available-data scope. Step 14 is ready for separate scoping;
it has not started and nothing was pushed.

## Step 14 - Globe imagery and visual quality (2026-11-15)

Started on clean `main` at `ee4c9e7`. Preserved Steps 1-13, viewer architecture,
development defaults and Git history. No dependencies, backend/API changes,
Step 15 work or GitHub push.

Implemented:

- Persistent Settings basemap selector: default bundled Natural Earth, opt-in
  detailed OpenStreetMap street map and existing token-gated ion aerial imagery.
  Source/loading/error badge is separate from renderer health. Supported Cesium
  providers, documented HTTPS endpoint and visible provider credits are retained.
  Older preferences/reset default to offline; deployment can disable community OSM
  with `VITE_ATLAS_OSM_ENABLED=false`. No private credentials are introduced.
- Natural Earth remains underneath online imagery, including Mercator polar caps.
  Twelve-second initial loading deadlines, no tile retries, browser-disconnect
  fallback and explicit manual recovery. Failed layers/listeners are removed;
  successful hidden layers/providers are reused. Generation guards prevent late
  ion attachment after switching, timeout or destruction. Local asset errors leave
  a labelled ellipsoid and a functional Retry globe action. No automatic reconnect;
  saved online preference is attempted once on a new page session.
- Bounded provider review selected the legitimate detailed map alternative rather
  than claiming unrestricted satellite imagery. OSM is best-effort/capacity-limited,
  with ODbL data, visible copyright and official licensing/tile-policy links.
  Browser HTTP caching/identification remain native; no scraping, bulk/offline tile
  download, proxy, cache-busting or prefetch feature. Cesium ancestor/sibling
  preloading is disabled. README records public-deployment limits and privacy.
- Terrain stays an ellipsoid without elevation. Assessed World Terrain requires
  ion access and content terms; no suitable unrestricted source was established.
  No terrain requests, buildings or misleading 3D-elevation claims. Native
  atmosphere/unshadowed imagery and quiet background avoid extra visual effects.
- Aircraft/satellite/vessel distance scaling and selected-only contrast-backed
  labels; white selected-earthquake outlines and explicit weather sample centers.
  Existing magnitude scale, clustering, selection, filtering, trails and opacity
  remain. Intelligence focus avoids duplicate geographic pins while geographic
  search/bookmarks keep pins. Weather/seismic legends use native keyboard-accessible
  disclosures in one bounded scrollable stack; source/freshness details remain.
  Zoom buttons use short native flights and respect reduced motion. Existing
  home/reset/north, object/region focus and timeline camera preservation remain.

Verification actually executed (Node 22.19.0, Windows CPython 3.12.16):

- Final frontend lint, strict typecheck, formatting, **173 tests / 31 files** and
  production build passed, including the final manual-retry correction. Nine new
  cases plus extended regressions cover provider configuration/credits, selection,
  persistence, timeout/offline/tile failure, hidden-layer failure, late ion results,
  cleanup, viewer stability, marker style and selected labels. Existing camera,
  reduced-motion, clustering and five-layer coexistence suites pass. All automated
  providers are mocked. A generic backend-status test selector initially matched
  the new basemap status instead; scoped it to the backend and reran successfully.
  Backend code/contracts are unchanged; backend checks were not required or rerun.
- Real installed Chromium, owned Vite 5173/demo API 8002: full globe, continent,
  country and city offline views; switching/persistence and camera controls.
  **One bounded headed online city check** received six real HTTPS PNG tiles at
  level 13, rendering London streets, neighborhoods, parks, bridges and the Thames
  at 4.5 km camera altitude, versus a coarse uniform land color at the same offline
  view. Both screenshots were inspected and camera displacement on switching was
  zero. No headless requests or automated wide-area scans of public OSM were used.
  The first sandboxed attempt did not verify online delivery; the successful
  unsandboxed headed run is the live evidence. No authenticated ion success claimed.
- Final offline/mocked Chromium regression at **1440x900, 1366x768, 390x844**:
  all five layers, aircraft/vessel/satellite selection and Inspector, selected labels,
  no duplicate focus pin, weather sample, actual three-event earthquake cluster,
  playback with stable camera, regional overlay/drawing cancellation, keyboard
  Settings, native legend expansion and no horizontal document overflow. Normal
  operation produced zero console/page errors. Navigation harness corrections
  accepted north equivalent to 360 degrees, used actual playback labels, closed the
  mobile Inspector and used Ctrl+K for mobile search; these were test assumptions.
- Browser mocking of tile HTTP 503 showed offline fallback and one remaining local
  imagery layer; 14 already-in-flight mocked requests settled with no later retries.
  Missing-local-tile simulation showed the labelled failure and manual Retry globe
  successfully restored local imagery. Expected resource errors in these deliberate
  failure tests are separate from normal-operation errors. Final mobile Settings
  fix was visually inspected: column layout, 322 px label/select, no overflow;
  geographic coordinate navigation and keyboard shortcut passed afterward.
- Screenshots inspected for globe/close-zoom imagery, selected markers, expanded
  legends, desktop/mobile and mobile Settings; QA artifacts remain ignored in
  `.tools`. Final manual-retry UI has focused unit and real-browser recovery evidence.
  Multi-layer request/resource reuse was checked; no CPU/GPU/FPS, heap or leak
  benchmark is claimed. Production shell JS 347.91 kB / 105.54 kB gzip; lazy Cesium
  engine 4252.99 kB / 1143.00 kB gzip. Existing >500 kB chunk warning remains.
  No remote CI, production-preview, cross-browser, physical-mobile or screen-reader
  verification claimed.
- Diff/whitespace review passed. QA browsers closed in `finally`; owned Vite/API
  servers stopped and no listeners remained on 5173/8002. Unrelated processes were
  untouched. Scoped execution and command-only Git ownership exceptions were used;
  no generated assets/build output, environments, credentials or QA files committed.

Limits: OSM is a map, not satellite imagery or a production SLA; availability and
terms can change. Online tiles disclose viewed areas, require network and are not
available for offline downloading. Offline Earth is coarse. Default offline means
locally served assets, not a service-worker application. Initial timeout is bounded;
ordinary later navigation uses provider tile errors/browser disconnect handling.
No 3D elevation/buildings or authenticated ion verification. Existing provider data
and historical coverage limitations remain; visual styling adds no new data accuracy.

Implementation commit: `299c059` (imagery lifecycle/Settings, camera, marker and
legend polish with regressions). A final documentation commit records provider
terms, usage and actual verification. Step 14 is complete in this compliant detailed
map/ellipsoid scope. Step 15 is ready for separate scoping only; it has not started
and nothing was pushed.

## Step 15 - v0.1.0 Windows Local Preview (2026-11-15)

Started on clean `main` at `a69844e`. Preserved history, development defaults,
five provider layers, architecture and export restrictions. No new provider,
database, native desktop infrastructure, dependency upgrade, public hosting or push.

Implemented:

- FastAPI serves the production frontend, version-matched Cesium workers/assets
  and extensionless UI routes alongside existing APIs. `/api/health` and
  `/api/geocode` match development proxy aliases; `/health` and `/api/v1` remain.
  Resolved static roots, traversal/missing-file checks, loopback Host/Origin
  boundary, no added CORS, nosniff/frame/referrer headers, immutable hashed assets
  and revalidation for remaining resources. No Vite server at runtime.
- `Start ATLAS.cmd`: Windows Python/dependency/build checks, reserved loopback
  socket, one foreground Uvicorn process, readiness-gated default-browser opening,
  existing-preview detection, explicit conflict errors and CLI port/no-browser/live
  options. Default demo overrides live provider selections and remote geocoding.
  Ctrl+C/Ctrl+Break stop the server; no child/reload server is spawned.
- `Setup ATLAS.cmd`: explicit one-time venv setup from 18 bundled pinned wheels,
  without network downloads/admin privileges. Requires user-installed Windows x64
  CPython 3.12; `ATLAS_PYTHON` supports installations without `py`. This is a
  dependency-aware local web bundle, not a self-contained/native app.
- `scripts/package-preview.py`: production build excluding root `.env` files and
  `VITE_*` shell values, allowlisted backend/demo/assets/notices/docs/wheels,
  deterministic ZIP timestamps/order, SHA256 file manifest and archive checksum.
  No environments, node_modules, metadata, caches, online tiles, restricted data
  or local credentials. Generated release remains ignored in `dist/`.
- Necessary preview labels, no redesign. Browser profiling found a real satellite
  playback bug: fractional elapsed milliseconds disagreed with ISO timestamp
  precision. Whole-millisecond clock updates and a behavior regression preserve
  response validation and predictions through playback/scrubbing.
- README quick-start plus LOCAL-PREVIEW, RELEASE-v0.1.0, NOTICES and STEP15-REVIEW
  document runtime/build/stop/recovery, provider classification, data integrity,
  export restrictions, security findings and measured performance limits.

Verification actually executed (Node 22.19.0, Windows CPython 3.12.16):

- Final frontend lint, strict typecheck, formatting, **174 tests / 31 files** and
  production build passed after the timestamp/preview-label changes. Backend full
  Ruff lint/format and **219 pytest tests passed, one skipped**. The skipped test
  needs Windows symlink privileges; traversal/Host/Origin/missing-file checks pass.
  New launcher tests cover readiness before browser dispatch, startup-failure
  socket cleanup, conflict/reuse, absent build, invalid ports and demo isolation.
  Package tests verify real prepared assets/notices/wheels, allowlisting, manifest
  and deterministic ZIPs; backend-only CI skips prepared-asset coverage when no
  frontend build/wheelhouse exists. No automated live-provider requests.
- `npm audit` reported zero known vulnerabilities (439 dependencies); isolated
  `pip-audit 2.10.1` checked all 24 lock entries with zero known advisories; `pip
  check` passed. Credential/private-key signature scan of 187 tracked/untracked
  source/document files found no matches. No secret values/configuration exposed.
  Scoped source/CI review retained bounded validation/fixed upstream URLs, refresh
  guards and safe CSV/GeoJSON. No security certification or remote-governance audit.
- Real production ZIP extracted into a path containing spaces. Setup installed
  all 18 wheels with `--no-index`. Launcher cold startup, duplicate reuse, missing
  environment and invalid Python diagnostics executed. Unit tests cover unrelated
  occupied ports/configuration/startup failure. Existing provider timeout/quota and
  error-state suites use deterministic mocks, not real provider access.
- Installed Chrome against the launcher-served extracted release, with external
  HTTPS blocked: recognizable offline Earth/attribution, all five enabled synthetic
  layers, search and four category Inspectors, UTC playback, world-region summaries,
  actual CSV (6029 bytes) and GeoJSON (11950 bytes) downloads with synthetic labels,
  Settings persistence, browser refresh, corrupt-preference recovery and bounded
  optional-imagery failure fallback. Desktop/laptop/mobile **1440x900, 1366x768,
  390x844** checked overflow and keyboard-reachable Settings/exports; screenshots
  inspected. No critical console/page errors in normal flows. Expected online
  failure requests were blocked deliberately, not treated as live imagery success.
- After the fractional-time correction, focused production pass retained one
  satellite after playback, five prediction HTTP 200s, all-layer globe screenshot,
  and zero console/page errors. Renderer-controls readiness **415 ms**; first
  offline tile resource observed **537 ms** in a fresh browser context (not cold
  disk-cache proof). Three-second browser animation-frame scheduling intervals:
  camera median **7.0 ms**, p95 **13.8 ms**, max **90.3 ms**; playback median
  **6.9 ms**, p95 **7.2 ms**, max **13.9 ms**. CPU script/task/layout duration deltas
  **1.519/2.070/0.023 seconds** across that focused scenario, not per-frame costs.
- Earlier four complete five-layer toggle cycles: forced-GC JS heap **25,897,504
  to 26,563,708 bytes** (+666,204 bytes, ~0.64 MiB), one canvas retained. World-region
  apply/read interaction **49 ms**, with 4 aircraft/1 satellite/6 vessels/1 weather
  sample/1 quake. These are browser scheduling/CPU/JS-heap samples, not measured
  Cesium draw FPS, GPU memory/timing, high-density stress or proof of leak freedom.
  No claimed speed optimization or comparable before/after speedup.
- Final shell JS **347.95 kB / 105.54 kB gzip**; lazy Cesium **4252.99 kB /
  1143.00 kB gzip**, 1733 transformed modules. Cesium dominates, is already behind
  the dynamic engine boundary, and shares substantial renderer/geometry/shader
  machinery. Warning remains visible rather than raising thresholds or risking
  worker initialization/offline behavior. Existing ESLint compatibility hold and
  two upstream Starlette/AnyIO test warnings remain unsuppressed.
- Graceful Windows Ctrl+Break generated Uvicorn shutdown/application-complete/
  process-finished logs; restart succeeded. Automation-terminal Ctrl+C injection
  did not deliver a usable signal; no claim that it directly verified human Ctrl+C.
  Default-browser launch additionally generated real frontend/worker/local-image
  requests, but native app access approval timed out before visible UI inspection
  or tab closure. That tab may remain open. All owned server PIDs (29508, 4548,
  32700) exited, owned Playwright browsers closed in finally, and port 8002 was
  verified free. Unrelated applications/processes were not stopped.

Release scope/limits: offline demo and production local-preview candidate delivered;
no real-time global coverage, durable history, production readiness, authenticated
ion success, new live-provider verification, cross-browser/physical-device/screen-
reader or remote-CI claim. Step 14's bounded OSM evidence is separate. OpenSky and
AISHub remain permission/authentication dependent; Open-Meteo live use requires
non-commercial confirmation; CelesTrak cooldown persists; USGS attribution and
all real-source export holds remain. Synthetic fixtures and Natural Earth need no
paid account. Security review found no scoped critical/high local-preview blocker.

**Not ready for public GitHub release:** the repository has no project license
grant; the owner must decide before redistribution. Third-party notices are
included without inventing a license. No tag is created while public-release
licensing remains unresolved. No commits/tags/releases are pushed or published.

Archive verification: `dist/ATLAS-v0.1.0-Windows-Local-Preview.zip`, **9,694,855
bytes**, 473 members including manifest and 18 runtime wheels. Full ZIP CRC and
every manifest SHA256 passed; repeated archive bytes were identical. No machine-
specific paths, source maps, environments, repository metadata or restricted cache
files found. Archive SHA256:
`72693fdf980bce5c26a2a1dd720e6084f09cbc5c7d836b886810fbee3dbce1af`.

Implementation commits: `5a5f532` (production serving/launcher) and `0463996`
(playback precision, preview labels and launcher regression). The final verified
packaging/documentation commit completes the candidate. No local tag created.
Final clean-tree status is recorded in the completion report.
Step 15 stops here; no next milestone or new features are started.

## v0.1.0 Windows setup path repair (2026-11-15)

Started on clean `main` at `9d1aa8b` for the reported extracted-ZIP setup failure.
No unrelated app behavior, dependencies, provider configuration, tags or pushes.

Diagnosis: the reported `backend\requirements-preview\.txt` addresses a `.txt`
file inside a `requirements-preview` directory. The real bundled filename is
`backend\requirements-preview.txt`. Inspected original ZIP member names and raw
Setup bytes: both contained the correct filename, with no extra separator. Actual
original-ZIP setup outside the checkout also succeeded on Windows CPython 3.12.16.
The extra separator's origin in the failing copy was not reproducible; no claim
that it was introduced by the checked-in packaging script or extracted layout.

Fix/hardening:

- Both scripts derive quoted absolute paths from `%~dp0`. Setup checks the exact
  requirements file and wheelhouse before creating a venv, reports their expected
  locations, and invokes isolated pip with `--no-index` and no version check.
  Start uses its absolute backend/runtime location while preserving loopback,
  foreground process ownership and CLI options. No filename was renamed.
- Packaging explicitly validates all required setup/start modules, requirements,
  demo and production assets and emits CRLF batch files independently of editor
  line-ending settings. The venv interpreter is generated by setup, not bundled.
- Added required-file rejection cases and an opt-in native Windows regression
  consuming the actual ZIP. It extracts to fresh temp storage outside the repo,
  invokes both scripts from an unrelated directory containing decoy setup files,
  checks actual offline installation/health/assets and signals only the owned
  console group for graceful shutdown. Documents the test command and skip rules.
- README, local quick-start and release notes explain the valid filename, fresh
  extraction recovery, path isolation, honest diagnosis and native verification.

Actual verification:

- Rebuilt the production frontend and ZIP with `scripts/package-preview.py`.
  Build passed; unchanged known Cesium large-chunk warning remains visible. No
  frontend source changed, so unrelated frontend application suites were not rerun.
- **15 release-package tests passed**, including real Setup and Start execution
  from the fresh outside-repository extraction under `%TEMP%/ATLAS setup fix native
  QA`. Standard Windows x64 CPython **3.12.16** created the extracted venv; all
  **18 pinned packages installed from bundled wheels**, with no downloads, and
  `pip check` passed. `/api/health`, HTML, production JS and Natural Earth image
  requests returned successfully. Completed shutdown logs and a free port verified.
- A focused real installed-Chrome smoke used that same extraction and actual
  launcher from the unrelated working directory: one rendered globe canvas,
  offline imagery loaded, **zero page/console errors**. Browser closed in finally;
  its owned launcher also shut down with application-complete/process-finished
  logs. No live provider/default-browser UI testing claimed for this repair.
- Full backend **231 passed, 2 skipped**, Ruff lint/format and packaging-script
  Ruff checks passed. Skips: existing Windows symlink privilege limitation and the
  opt-in native ZIP test in the default run; that native test ran successfully in
  the separate 15-test release invocation. Two existing upstream test-client
  deprecation warnings remain unsuppressed. Diff/whitespace review passed.
- Final archive: **9,696,477 bytes**, 473 members, 18 wheels. Full CRC and every
  SHA256 manifest entry passed; repeated archive writes were byte-identical.
  All **401 runtime files** in the final documentation-refreshed ZIP exactly match
  the native-tested extraction. Archive SHA256 and sidecar updated to
  `841fe5ab204485b3bf7ef33e5e7bf36f1fe620f7ec381285143a5aae10e4c7f0`.
  This replaces the earlier Step 15 ZIP/checksum at the same ignored dist path.

Public licensing and other Step 15 limitations remain unchanged. A single focused
repair commit records these changes; no release tag, GitHub release, push or next
milestone is created. Working-tree status is reported at completion.

## Step 16 - v0.2.0 live data local preview (2026-11-15)

Started on clean `main` at `e04e922`. Preserved history and existing provider,
timeline, search, Inspector, analytics, bookmarks, filtering and export boundaries.
No push, tag, public release, project-license grant or next milestone was started.

Implemented:

- Persisted Live/Demo/Offline selector, independent of timeline Live/current, and
  separate backend live/demo caches selected per local request. Live is the online
  default; browser disconnect temporarily selects Offline. No silent synthetic
  fallback. Legacy API callers retain their original environment-selected behavior.
- Automatic independent startup for aircraft, CelesTrak Stations, past-24-hour USGS
  earthquakes and appropriately configured camera weather. Ships are initially off
  and explicitly require configuration. Persisted one-click switches, object
  counts, source/update status and optional refresh in one compact manager; advanced
  controls remain under a disclosure. Valid empty results are LIVE, not failures.
- OpenSky-first regional aircraft when authorized/configured, with keyless adsb.lol
  fallback. Four-degree camera-focus cells, 180 nautical-mile upstream radius and
  clipping, 500-contact cap, three-minute minimum, 480/day local budget, bounded
  Retry-After/exponential backoff and primary authentication hold. Correct metres,
  m/s, heading, position time, registration/type and observation age. No military
  classification, global coverage or invented flight paths. ODbL credit is visible.
- CelesTrak's persisted two-hour guard and non-200 review halt remain; local SGP4
  calculations and timeline predictions preserve element epochs/age. Only Stations
  is currently supported. USGS refreshes every five minutes with its shared
  one-minute upstream guard; 1/7/30-day windows, depth/magnitude filters and clustering
  remain. No synthetic event is labelled USGS.
- Camera focus debounces outside high-frequency React state. Weather uses cached
  geographic cells and a ten-minute bounded cache, preserves the non-commercial
  confirmation requirement, model-current provenance and controls. Explicit selected
  coordinates remain pinned until Follow camera focus is chosen.
- Optional server-side AISStream WebSocket with bounded region, frame/queue/contact
  limits, MMSI/name/navigation normalization, deduplication, ten-minute expiry and
  leased lifecycle. Reconnection backs off; rejected keys halt. Other service errors
  reconnect without incorrectly declaring an invalid key. Disable/hide/history/mode
  changes and backend shutdown close the owned connection. Existing AISHub remains.
- Closer 15,000 km home view facing central Europe. Natural Earth, OSM and ion remain.
  Esri reviewed and deferred: no unrestricted standalone authorization established.
  No paid Google dependency, restricted tile download or online imagery bundling.
- v0.2.0 launcher identity/default startup, pinned BSD `websockets==16.0` runtime
  dependency and 19-wheel offline Windows bundle. All unrelated frontend dependency
  lock entries exactly match the pre-Step-16 versions/metadata. Updated README,
  LIVE-DATA, LOCAL-PREVIEW, NOTICES and release notes; two attributed review images.

Verification actually executed (Node 22.19.0, Windows CPython 3.12.16):

- Final frontend lint, strict typecheck, formatting, **179 tests / 32 files** and
  production build passed. Meaningful new mode/automatic-loading/weather-debounce/
  stale-response/pinned-selection regressions plus existing timeline/Inspector/
  exports/camera/resource suites. Unit provider responses are mocked. Final shell
  JS **356.81 kB / 108.42 kB gzip**; lazy Cesium **4253.18 kB / 1143.03 kB gzip**.
  Existing >500 kB warning remains, without claiming a benchmarked speedup.
- Backend full Ruff lint/format and **251 passed, 2 skipped**. Twenty live activation
  cases cover regional fallback, bounds, quota/backoff, normalization, isolated modes,
  cached Offline weather, AIS authentication/reconnection and shutdown. Skips are
  existing Windows symlink privileges and opt-in native release execution; the latter
  ran separately and passed. Two existing upstream deprecation warnings remain.
- **15 final native release tests passed** against the rebuilt actual ZIP, extracted
  outside the checkout into a short path containing spaces. Setup installed all
  **19 pinned wheels with no downloads**, `pip check` passed, Start served production
  HTML/JS/Natural Earth, and Ctrl+Break produced application-complete/process-finished
  logs with the port free afterward. One earlier excessively deep QA path exceeded
  Windows' legacy limit during ensurepip; documented short-path recovery without
  changing system settings. An initial test-root-inside-repo assertion was corrected
  by using an outside-repository path, as the existing native test requires.
- Real production-preview HTTP/provider results, separately from unit mocks:
  keyless adsb.lol yielded **154 regional aircraft** (later 155 and 150), CelesTrak
  yielded **17 Stations predictions**, USGS yielded **185 earthquakes** (later 187),
  and configured Open-Meteo yielded **one real model-current sample**. Initial Sahara
  aircraft response legitimately contained zero records and was labelled LIVE/zero.
  No initial manual layer refresh was needed. The packaged globe/manager screenshots
  show real data, not fixtures. Weather confirmation was enabled only for QA.
- CelesTrak was downloaded once during live checkout verification. The extracted
  live checks carried that verified local cache/guard forward outside the ZIP to
  honor the two-hour cooldown. No second download or guard bypass was claimed for
  those packaged checks. Archive contains no orbital cache or raw live observations.
- Installed Chrome against the launcher-served extraction: real aircraft focus and
  canvas click reopened the Inspector with sourced details and age; missing maritime
  key showed KEY REQUIRED. Explicit Demo loaded five synthetic layers and shared UTC
  playback; Offline selection persisted across refresh. Real desktop/laptop/mobile
  **1440x900, 1366x768, 390x844**, keyboard Escape/focus restoration, manager controls
  and document overflow checks passed; screenshots inspected. Normal flows produced
  zero console/page errors. No physical-mobile/cross-browser/screen-reader or CI claim.
- Final packaged weather regression used explicitly labelled Demo with external
  browser HTTPS blocked: 47.4/8.5 stayed pinned after the actual camera flight, and
  Follow camera focus restored automatic sampling. Zero external requests and
  console/page errors. First browser assertion had reached an older owned preview
  reused on port 8002; verified its ancestry, stopped it, and verified exact final
  served assets before the successful rerun. Playback-label/preference-init harness
  assumptions were also corrected; no unresolved application failure remains.
- Timers/controllers, camera-response discard, caches, counts and stream buffers are
  bounded; no per-frame provider requests or extra viewers. No measured GPU/FPS/heap
  or high-density performance claim. Existing real-data export restrictions remain.

Limits: aircraft coverage/quotas vary; satellite positions are calculated, not direct
observations; long USGS windows can truncate; weather is sparse model data with a
retained non-commercial-use gate. AISStream/OpenSky/AISHub/ion authenticated success
remains unverified without credentials. Offline observations/weather are process-local
and may be empty after restart. Esri and public redistribution remain authorization/
licensing decisions. Use a short writable Windows extraction path.

Implementation commits: `2a4314f` (mode-isolated live services/providers), `61799ec`
(automatic loading/manager) and `91e10c6` (pinned selected-weather locations). The final
packaging/documentation commit records the service-error classification regression,
lockfile metadata correction and verified release; its hash is in the completion report.
Archive/checksum and final cleanup are recorded below after the documentation refresh.

Final archive: `dist/ATLAS-v0.2.0-Windows-Local-Preview.zip`, **10,396,738 bytes**,
**481 members**, 19 wheels. CRC, all manifest SHA256 entries and byte-identical
repeat serialization passed. All **405 runtime files** exactly match the final
native-tested extraction; only documentation/review images were refreshed afterward.
Credential/private-key/cache exclusions passed. SHA256:
`99fdb8354e42725247068f0e6d014f67d3fb6b774fc0e5c15ba29bb41ebed460`.

Owned Chrome QA browsers closed in `finally`. Final owned server [31092] logged
application-shutdown-complete/process-finished after Ctrl+Break; the 8002 listener
was absent afterward. Earlier owned QA servers were stopped by verified ancestry;
unrelated processes were not terminated. No new native default-browser tab was
opened by these checks (`--no-browser` plus installed Chrome automation); readiness
dispatch remains covered by existing launcher tests. Final documentation refresh
also passed 14 package regressions and diff/whitespace review. Full suites were not
repeated for documentation-only changes. Step 16 is complete in the documented
provider-access scope; the next milestone remains unstarted. Final Git cleanliness
and packaging commit hash are reported in the completion response.


## Step 17 - Minimalist UI and cinematic globe (2026-11-15)

Completed only the requested Step 17, preserving v0.2.0, providers, modes, retained
history, search/Inspector, analytics/bookmarks/exports and Windows launchers.

- Full-workspace globe behind a compact floating rail/search/actions, nonmodal
  desktop layers and collapsed floating Inspector; mobile uses accessible sheets.
  Slim UTC timeline exposes advanced controls on demand. Primary aircraft metrics
  precede secondary identity/provenance. No new dependencies or broad service rewrite.
- Bundled public-domain NASA Blue Marble with source credits, selectable Natural
  Earth fallback, retained OSM/ion, camera-preserving switching and portrait/landscape
  home fitting. Esri authorization remains deferred; no paid photorealistic service.
- Directional aircraft and bounded 650 ms observation-arrival transitions; no stale
  gap bridging, prediction, historical tweening or reduced-motion animation. Cleanup,
  source provenance, clustered quakes, satellite tracks and vessel trails retained.
- Frontend lint/typecheck/format/build and **187 tests in 32 files** passed. Backend
  Ruff and **252 passed, 2 skipped**; separate actual ZIP **16 native tests passed**,
  executing Setup/Start from fresh outside-checkout extraction with 19 offline wheels.
  Production NASA serving is now a required release file/native asset regression.
- Final packaged Chrome pass at 1920x1080, 1366x768, 1280x800, 390x844: populated
  markers/Inspectors, panels, switches, focus, timeline, coordinates/bookmarks,
  basemap camera preservation, Offline persistence, reduced motion and no overflow.
  Actual aircraft canvas picking and forward/reverse search focus trap/restoration
  passed. Synthetic CSV/GeoJSON downloads passed. Zero normal-flow console/page errors.
  Expected blocked-OSM errors verified actual fallback. No new online OSM/ion success.
- Separate live results: 133 aircraft, 17 calculated Stations positions, 187 quakes;
  weather reported configuration required, ships stayed key-gated. CelesTrak guard
  was carried forward outside the ZIP; no repeated element download/guard bypass.
- Canvas at 1366x768 increased from 1244x390 to 1366x740; home Earth fully fits.
  Packaged controls ready 1166 ms, NASA response complete 2123 ms. Populated camera
  scheduling median/p95/max 7.0/7.1/257.3 ms; second sample max305.3 ms. Investigation
  with layers off: NASA 6.9/13.9/97.3 ms (six51-89ms long tasks), Natural Earth
  6.9/7.1/34.9 ms (none). First-pan stalls remain; these are scheduling samples,
  not draw FPS, GPU costs, stress/leak proof or a matched before/after speedup.
- Existing Cesium large-bundle and two upstream backend deprecation warnings remain.
  An earlier native invocation warned about checkout cache permissions;
  the final native repeat passed all 16 with a writable temporary cache. No physical-device/cross-browser/screen-reader/remote-CI claim.

[Step 17 review](docs/STEP17-REVIEW.md) contains architecture, source/imagery terms,
actual screenshots, verification, measurements and limitations. Implementation
commits: `91bc99f` (UI) and `f944745` (accurate AIS provider label, two regressions). Final archive: `dist/ATLAS-v0.2.0-Windows-Local-Preview.zip`, **17,642,943 bytes**,
**497 members**, **19 wheels**. All **406 runtime files** equal the native-tested
extraction; CRC, every manifest SHA256, deterministic repeat serialization and
credential/cache exclusions passed. Archive SHA256:
`8f098290661bd3c288f4fae495528f84f918e174cfe0233253835984be0625ee`.
The checksum sidecar is updated. Final documentation packaging regressions: **15
passed, 1 native test skipped** (native was already separately executed). No push,
tag, public release or next milestone. Project public-redistribution license
remains an owner decision; no new approval flow was imposed on this UI milestone.


Owned Chrome QA instances closed in their finally blocks. Both checkout preview
processes shut down; the final extracted launcher received targeted Ctrl+Break.
Shutdown completion and loopback port release were checked. The final packaging
commit hash and clean-tree status are recorded in the completion response. Step 17
stops here; no next milestone is started.

Final provider-label rebuild repeat: all 187 frontend tests, native 16/16 and the
reusable full packaged browser regression passed. Controls ready 1346 ms; NASA
response complete 2161 ms; camera scheduling median/p95/max 7.0/7.1/263.8 ms.

## Step 18 - Earth imagery and globe performance (2026-11-16)

Preserved v0.2.0 and the Step 17 UI, starting from clean main. Step 18 only;
no push, tag, publication, new dependency or next milestone.

- Added explicit opt-in EOX Sentinel-2 cloudless 2016, licensed CC BY 4.0 with
  visible credit and reasonable-traffic/fair-use limits. Verified official WMTS
  capabilities and actual browser tiles. Much better city geography than NASA;
  roughly 10 m historical imagery, still soft at close zoom, no 3D buildings.
  Esri remains deferred because suitable standalone keyless authorization was not
  established. Preserved NASA/Natural Earth/OSM/ion; no restricted tile packaging,
  bulk prefetching, persistent offline tile cache or unlimited-free-access claim.
- Optional ion World Terrain, independent of imagery, with ellipsoid fallback,
  initialization deadline, stale-response guards, tile failure handling and cleanup.
  Offline disables remote terrain and imagery without moving the camera. Aircraft
  and satellites retain source absolute altitudes; surface weather/quake symbols
  clamp. No ion token was configured: authenticated imagery/terrain success remains
  unverified. Documented eligible free ion account/token setup and quotas. Google
  photorealistic 3D through ion investigated but not implemented or authenticated;
  no mandatory Google Maps billing dependency.
- Basemap switching disposes previous optional providers instead of retaining hidden
  textures/work. CPU profiling confirmed mouse-move picking enters offscreen draw
  paths; hover now coalesces and cancels during navigation. Click picking remains.
  Camera commands/reduced motion preserved; search frames at 30 km. Small visible
  imagery-loading/fallback feedback. Fixed live source/NASA credit overlap caught
  during QA, with actual rectangle/visual checks at all four required sizes.
- Matched three-run isolated Chromium first-pan scheduling maxima before
  13.9/18.0/21.2 ms, after 14.9/15.7/20.8 ms; no long tasks in either. Pick-stack
  samples fell 27/22/26 to 7/5/6. Earlier 257-305 ms stalls were not reproduced:
  no measured navigation-latency speedup, eliminated-stall, GPU FPS or leak claim.
  Final extraction repeat maxima 7.2/27.9/20.8 ms. CPU/heap/tile/console evidence
  and measurement limits are in docs/STEP18-REVIEW.md and STEP18-MEASUREMENTS.json.
- Live native-preview run: 165 actual Dallas aircraft, 17 Stations predictions,
  183 USGS events (184 later), nine real Open-Meteo model samples. A visibly framed
  165-aircraft regional pan measured median/p95/max 6.9/7.1/10.3 ms, heap 49.4 MB,
  no long tasks and one canvas. Final credit-corrected repeat: 171 real aircraft,
  17 predictions, 185 quakes, nine weather samples, 6.9/7.2/21.0 ms, heap 43.8 MB,
  zero console/page errors. Source freshness/uncertainty remain intact. Ships were
  off/key-gated. CelesTrak guard/cache carried outside the ZIP, without a repeat
  download or guard bypass. Weather eligibility confirmation was QA-shell-only.
- Full frontend checks passed: 192 tests/34 files, then one additional terrain
  lifecycle regression passed in the affected 13-test viewer suite (193 unique
  tests overall). Relevant imagery/hover tests passed after final code edits.
  Final lint/typecheck/format/build passed. Backend Ruff and 252 passed/2 expected
  skips; initial Temp/cache permission errors resolved with fresh writable test
  storage. Two existing upstream deprecation warnings remain. Cesium large-chunk
  warning remains (lazy engine 4257.31 kB / 1144.55 kB gzip).
- Actual final ZIP native tests 16/16: fresh outside-repository extraction, quoted
  paths with spaces, unrelated caller directory, all 19 wheels installed offline,
  production HTML/JS/Natural Earth/NASA, graceful shutdown and free port. Existing
  packaged browser integration passed all four requested viewports, five synthetic
  Demo layers, picking/Inspector, keyboard focus, timeline, bookmarks/downloads,
  reduced motion, camera preservation and Offline persistence. Final EOX tests
  passed real tile/credit checks at 1920x1080, 1366x768, 1280x800, 390x844, city/
  continental/close screenshots, no overflow, unchanged Offline camera and no new
  external Offline imagery requests. Saved-online-preference Offline reload also
  passed with zero external requests. Blocked tiles fell back to Natural Earth;
  their expected console errors are separated from zero normal-flow errors.
- The first live harness switched before the existing focus debounce; corrected
  timing and inspected request headers established the Dallas run. Early 114/126
  counts were European observations, never fabricated or claimed as Dallas.
- Refreshed Windows Local Preview ZIP and checksum at the existing dist path.
  CRC/all manifest SHA256/determinism and exact runtime equality with the final
  native-tested extraction verified after documentation refresh. No token,
  environment, private key, live-data cache, raw observations or source maps packed.
  Application commit: 17a145f. Final attribution/QA/documentation commit and clean
  working-tree status are reported on completion. Owned QA browsers and launchers
  are closed; unrelated processes remain untouched.

Known limits: imagery detail/vintage and public-service availability; no verified
ion terrain/photorealistic/vessel authentication; no proven fix for all occasional
first-pan stalls or long-duration high-density/GPU behavior; no physical mobile,
cross-browser, screen-reader or remote-CI evidence. Project public redistribution
license remains an owner decision. Step 18 stops here.
## Step 19 - Worldwide high-resolution imagery preparation (2026-11-17)

**In progress: visual acceptance pending an eligible local ion token.** The user
chose worldwide Cesium ion first rather than free regional-only aerial imagery.
No authenticated tiles, HD after screenshots or worldwide building-level detail
are claimed. No next milestone, push, tag or publication.

- Added masked runtime Settings token entry, Apply/Forget, tab-memory credentials
  and no credentialed rebuild/storage/archive. `VITE_CESIUM_ION_TOKEN` is no longer
  read. Existing preferences/global/offline imagery and minimalist UI remain.
- Existing globe boundary applies credentials without replacing Viewer/camera;
  generation guards/fallbacks preserved. Official asset-2 endpoint supplies Bing
  credentials; explicit HTTPS tiles retain ion and supplier attribution. Access/
  quota failures have actionable messages without echoing provider error bodies.
  Optional asset-1 World Terrain remains independent with ellipsoid fallback.
- Quiet subsequent tile-loading feedback and bounded timeout; aerial-ready zoom
  can reach 150 m, other basemaps retain 1.5 km floor. This is a navigation bound,
  not a promise of source resolution. Fixed cached local readiness false timeout,
  covered by unit and affected actual packaged-browser repeats.
- Inspected actual God's Eye View source at 624c229bc2a86fc1e47ed34c95fc7cefa2ac1676,
  including mapImagery/defaultSources/controller/terrain/credits/viewer/config.
  Documented exact Esri endpoint, direct browser use, OSM fallback and separate
  imagery/terrain stacks; source use is not a license grant. Official Esri review
  did not establish suitable anonymous standalone rights, so it remains disabled.
  Ion and MapTiler eligible free-tier limits and regional alternatives documented
  in docs/STEP19-REVIEW.md; no reference implementation copied.
- Actual Chrome matched-pose baselines at global/continental/city/neighborhood
  scales, NASA/Natural Earth/OSM/EOX; Zurich/Dallas/Delhi close images saved.
  EOX is visibly soft at 1.5 km. These existing-provider comparisons are **not** HD
  improvement evidence. New provider/max-useful-zoom/terrain success still pending.
- Frontend full lint/typecheck/format, 203 tests/36 files and build passed;
  two subsequent meaningful failure-message/cached-completion cases passed in
  the final affected 19-test suite (205 unique tests overall). Final static checks
  and production build passed. Existing large-Cesium-chunk warning remains.
- Backend full Ruff/format and 252 passed/2 expected skips, two existing upstream
  deprecation warnings. Packaging-script Ruff passed. Rebuilt ZIP's native tests
  passed 16/16 using fresh outside-repository extraction and 19 bundled wheels,
  without downloads, including Setup/Start/production assets/graceful shutdown.
- Actual extracted-preview existing browser regression passed five Demo layers,
  picking/Inspector, search/bookmark, timeline, exports, reduced motion, focus,
  all four required viewport sizes and Offline persistence. New configuration
  workflow passed at 1920x1080, 1366x768, 1280x800 and 390x844; no overflow,
  masked/cleared input, Apply/Forget/reload, focus restoration and no token storage.
  Mocked browser 401/403/429/503/slow metadata and no new Offline imagery requests
  passed. Zero normal-flow console/page errors; injected errors kept separate.
- Initial baseline QA harness completed all 24 samples but stopped on a collapsed
  Forget disclosure; corrected affected workflow passed. One original NASA Dallas
  city false-readiness timeout is retained in measurements; affected repeated
  EOX/NASA transition in final build passed after the readiness fix.
- Packaged controls ready 1,315 ms, NASA complete 2,233 ms; populated Demo camera
  scheduling 7.0/13.9/20.8 ms median/p95/max (296 samples). Not draw FPS, cold-cache,
  matched speedup, HD latency, GPU/memory or long-duration evidence.
- Windows ZIP/checksum refreshed at existing dist path. Final documentation-only
  serialization preserves native-tested runtime files. Implementation commit
  45fc2ed. Final evidence/packaging commit and working-tree status are reported on
  completion of this preparation. No token was supplied or bundled.

Remaining Step 19 work: user-provided eligible public read-only token, real ion
metadata/tiles/credits, identical-camera before/after building-detail acceptance
in supported cities, useful maximum zoom, authenticated terrain on/off, repeated
HD switching, rapid HD zoom and measured provider performance. If Bing is not
visibly better, investigate authorized MapTiler/other global alternatives. Do not
mark Step 19 complete or begin Step 20 until visual acceptance is established.

Final preparation delivery: 529-member Windows ZIP; all 406 runtime/wheel files
match the native-tested extraction, CRC/all manifest hashes/deterministic repeat
and documentation links passed. Owned Chrome contexts and three owned QA servers
closed; no listeners remained on 5173/8001/8002. Final archive SHA256 is in its
sidecar. Step 19 remains visually incomplete pending the user's local token.

## Step 19 - Verified high-resolution satellite/aerial imagery (2026-11-17)

Completed Step 19 in the documented supported-location scope after the user
supplied their own local public read-only ion token. The preparation entry above
is historical; visual acceptance is now established with actual imagery. No
uniform worldwide building-level resolution, live imagery or 3D building claim.
No next milestone, push, tag or publication.

- Real Bing Aerial through the official ion asset-2 endpoint visibly improves
  matched Zurich, Dallas and Delhi city/neighborhood views over EOX. At 1.5 km,
  individual roofs, roads, station/bridge geometry and parking layouts are clear.
  Actual 150 m EOX/ion pairs also saved at identical settled numeric camera poses.
  Zurich/Dallas show vehicle/roof detail; Delhi is softer at extreme close zoom.
  Copyright years/tile levels do not establish native ground resolution or dates.
- Found and fixed an actual close-camera preservation bug: choosing a coarse map
  while at 150 m let Cesium's collision floor push the camera out to 1.5 km.
  The floor now preserves an existing close camera and rises as the user zooms
  out. North-up retains close altitude. Initial mislabeled maximum samples were
  excluded and replaced with genuine 150 m evidence; no hidden app QA globals.
- Real service metadata/imagery/terrain tile HTTP 200 responses, retained Bing
  logo/ion/supplier credits, all four HD viewport sizes, repeated EOX/ion switches,
  rapid zoom, one canvas, and World Terrain on/off passed. Blocked terrain metadata
  restores ellipsoid without replacing aerial imagery or moving the camera;
  blocked Bing tiles use local fallback. Offline schedules no new online imagery
  or terrain requests. Fault injection is distinct from real authenticated access.
- Final extracted build's existing feature regression passed both with local
  imagery and with real ion/terrain enabled before populated Demo flows: five
  synthetic layers, picking/Inspectors, timeline, bookmarks, synthetic exports,
  keyboard focus, all four sizes and Offline. No normal-flow console/page errors.
  No precise vertical-datum agreement or real-time observation accuracy claim.
- Final full frontend lint/typecheck/format/build and **206 tests / 36 files**
  passed. Backend remains unchanged from the prior full Ruff/format and
  **252 passed / 2 expected skips** in this milestone. New rebuilt ZIP native
  tests **16/16** passed after the camera fix, including fresh extraction, all
  19 offline wheels, Setup/Start, production assets, graceful shutdown/free port.
  Existing Cesium large-chunk and upstream backend deprecation warnings remain.
- Authenticated matrix has 32 accepted samples across global/continental/city/
  neighborhood scales and six corrected maximum-close samples. Ion switch-to-
  settled 634-11,583 ms includes UI/wait overhead; first Delhi detail load was
  slow, near the timeout. Real 150 m ion switches 795/825/1,222 ms. No claim that
  HD imagery is faster than coarse imagery. Final populated scheduling med/p95/max
  local 7.0/14.0/21.4 ms, ion+terrain 6.9/13.9/20.8 ms; uncontrolled warm-cache
  runs, not draw FPS or a causal performance improvement.
- docs/STEP19-REVIEW.md records the exact reference source files, Esri entitlement
  decision, ion/MapTiler eligibility/limits, matched screenshots, reproducible QA,
  measurements and known limits. README/preview/release/provider notices updated.
  Windows ZIP/checksum refreshed with attributed review screenshots and no token,
  raw provider tiles, credential file, environment or observation caches.
- Application fix/real-imagery QA commit: c2a0a55 (following preparation commits
  45fc2ed and df8cc83). Final documentation/evidence commit is in the completion
  response. All owned browser contexts and three owned QA servers are closed;
  no listener remains on 5173/8001/8002. User's token stays only in the ignored
  local QA file; tab credentials are cleared on close/reload. No token was printed.

Limits: variable source resolution/coverage/vintage, slower cold detailed loading,
account eligibility/quotas, per-tab token re-entry, unmeasured long-duration GPU/
memory/high-density and precise altitude-datum agreement; no physical-device,
cross-browser, screen-reader or remote-CI evidence. Source detail outside tested
cities needs its own visual check. Project public-redistribution license remains
an owner decision. Step 19 stops here; no Step 20 authorization is inferred.

## Step 19 follow-up - Persistent Windows ion configuration (2026-11-17)

Completed only the requested token-persistence follow-up; no Step 20, push, tag or
publication. Existing history/provider behavior and imagery quality are preserved.

- Original ion token saved outside checkout/ZIP in
  `%LOCALAPPDATA%\ATLAS\credentials\cesium-ion.dpapi`, using Windows DPAPI
  CurrentUser, not machine-wide protection. Encrypted atomic writes/read-back,
  bounded input, corruption/failure handling and serialized migration. No new
  dependencies, environment secrets, hardcoded key or browser storage.
- Development automatically imports `.tools/step19-ion-token.txt` once when no
  saved state exists, verifies the protected read-back, then removes only the
  exact imported plaintext file. The user's real file was migrated and removed.
  The packaged application reads the same user-specific protected configuration.
- Settings replacement/removal persist. A removal marker prevents development
  re-import after restart; explicit save restores access. Invalid saves/errors
  never echo credential bodies. The user's original token was restored after
  destructive-state QA and remains protected for normal startup.
- The frontend receives only configured state/non-secret revision, never the
  original saved token. Same-origin loopback-only, unlisted, no-store operations
  accept updates and broker fixed ion asset 1/2 metadata. Original token stays
  backend-side, sent to Cesium over HTTPS Authorization; the validated Origin is
  forwarded, preserving account URL restrictions. Only provider-issued imagery/
  asset credentials and credits reach the browser. No tile proxy/cache or public
  original-token read API. Local same-user/admin software remains a trust limit.
- Existing token accepted 5173/8002 but its default-port-8001 metadata probe returned
  403. Kept that token and its permissions/origins unchanged. Saved non-secret
  `%LOCALAPPDATA%\ATLAS\preview.json` with port 8002, which the normal Windows
  launcher now honors for this user. CLI --port wins; unconfigured installs retain
  8001, development remains frontend 5173/backend 8001. No global system setting.
- Abort guards stop deferred local provisioning/scoped terrain renewal after
  Offline, removal, replacement or destruction. Existing camera, credits, local
  imagery and terrain fallbacks remain. Loading/save errors are explicit.
- Full final frontend lint/typecheck/format/build and **213 tests / 39 files**
  passed. Backend Ruff/format and **277 passed / 2 expected skips** passed;
  two pre-existing upstream deprecation warnings remain. Real current-user DPAPI
  encryption/decryption/tamper rejection tested with fixture credentials. Storage,
  atomic failure, concurrency, persistent removal, origin/Host/Fetch Metadata,
  bounded-body/error privacy, scoped metadata, no-store and port guards covered.
  Initial Dashboard health tests assumed all fetches were health calls; isolated
  the separately tested credential hook and reran successfully. Formatting fixed.
- Actual installed Chrome against development: **400 real imagery responses**,
  **27 terrain responses**, automatic load, browser refresh, **three owned process
  restarts**, Settings replace/remove/restart/restore, no browser-stored token or
  original token in API responses/URLs/logs. No plaintext import file remains.
- Actual final fresh-extracted Windows application: normal launcher used per-user
  port 8002 without --port; HD automatically loaded, survived refresh and restart,
  **282 real imagery responses / 27 terrain responses**, zero normal-flow errors.
  All four sizes passed without overflow. A delayed metadata request cancelled on
  Offline with no new external provider requests. Real screenshots inspected.
  First packaged QA saw one expected connection-refused error while deliberately
  terminating the server for restart; the corrected harness records that narrow
  restart window separately. Final run had zero console/page errors.
- Final actual ZIP native tests **18/18**: fresh outside-checkout extraction,
  quoted paths, offline Setup using all 19 existing wheels, Start/production assets,
  Ctrl+Break graceful shutdown and released port. Required release guards now
  include both local-ion backend modules. Final documentation-only serialization
  preserves byte-identical native-tested runtime; CRC/manifest/determinism and
  original-token/user-settings/archive exclusions are checked on final delivery.
- Updated README, LOCAL-PREVIEW, release/provider notices, current setup guide
  `docs/LOCAL-ION-CONFIG.md`, sanitized verification JSON and attributed screenshots.
  Step 19's session-only setup/QA is marked historical; visual evidence retained.
  Implementation commits: f2155db, 7b1b921. Final evidence/package commit is in the
  completion response. ZIP stays at the existing dist path with updated checksum.
- Owned Chrome contexts and backend processes closed by the QA harness; owned Vite
  stopped. No listeners remain on 5173/8001/8002; unrelated processes untouched.

Limits: Windows-user DPAPI context required; lost/inaccessible protected state
needs a new Settings save. Removing local configuration does not revoke the Cesium
account token or immediately expire credentials in another tab. Personal loopback
boundary is not authentication against malicious local software. Account quotas,
allowed origins and variable imagery detail/vintage remain; no new broad license,
uniform-resolution, physical-device, cross-browser or remote-CI claims. Existing
Cesium large-chunk warning remains. User token and preview settings are never
included in Git or the clean Windows archive. Stop at this follow-up.


## Step 20 ? Live Aircraft & Satellite Tracking (completed 2026-11-17)

- Added compact Inspector Follow/Stop, overhead and reliable-heading behind views,
  orbital satellite view, follow zoom, overview and camera-preserving exit. Manual
  gestures cancel follow. Existing marker selection, loaded-data search, timeline,
  Live/Demo/Offline, ships, weather, earthquakes, bookmarks and exports are retained.
- Aircraft use bounded 650 ms arrival interpolation with shortest longitude/heading
  wrap, no extrapolation and five-minute retention. Selected-only trails use real
  retained source observations with gap/jump splitting and existing two-hour,
  60-per-aircraft, 5,000-record/8 MiB limits. Demo history uses its source clock.
- Added bounded timestamped SGP4 altitude paths: past 45 / future 90 minutes,
  30-second samples, cyan past and magenta future, plus the existing surface path.
  Selected sampled motion persists when paths are hidden. Invalid/expired paths,
  stale elements, provider-error snapshots and unavailable predictions are explicit.
- Sustained live QA exposed a cooldown-boundary timer bug. Polling now waits the
  full interval after completion and shares in-flight camera loads. No provider
  limits were bypassed. ENY3586/a3899d stayed followed across real observations
  180.144 seconds apart; camera moved 33.77 km and three observations were retained.
- Real verification: adsb.lol Dallas-region feed returned 252 aircraft in UI QA
  and 288 in sustained QA; performance run used 239 aircraft, 17 current CelesTrak
  predictions and 175 earthquake records. Real ISS/NORAD 25544 follow moved about
  20.5 km in 2.2 seconds using 10-hour-old elements. Positions are predictions,
  not observed telemetry. OpenSky was unconfigured; its fallback was exercised.
- Performance, headless Chromium 1366x768: render interval p95 7.9 ms without
  terrain / 8.5 ms with Cesium terrain; six 239-marker updates 1.8?6.1 / 1.7?4.9 ms;
  no long tasks in the measured windows. Separate 200-aircraft synthetic stress,
  refresh and outage checks passed. These are machine/session measurements, not
  an improvement claim, universal FPS guarantee or long-duration leak test.
- Bing content usage restrictions prohibit the intended asset-tracking use.
  Mobile layers therefore use EOX when ion/Bing is saved, including Demo. Disable
  aircraft/satellite/ship layers for HD exploration. Credential and preference
  persist. No Bing requests occurred in real tracking QA. EOX is not a building-
  level aerial substitute; uniform worldwide detail is not claimed.
- Step 19.1 DPAPI CurrentUser storage, private broker, replacement/removal and
  per-user packaged port 8002 are unchanged. Development and packaged HD loading
  passed refresh/restart and terrain tests; no repeated entry or plaintext file.
- Final checks: frontend lint, typecheck, format, 224 tests/42 files and production
  build; backend Ruff lint/format, 283 passed/2 opt-in skipped; native ZIP 18/18
  with fresh extraction, offline wheels, Setup, Start, graceful shutdown and port
  release. Windows Setup hit a platform path-length limit in an overly nested
  temporary extraction; the shorter fresh path with spaces passed. No system
  settings were changed. Existing Cesium bundle and backend deprecation warnings
  remain documented. Real Chromium at 1920x1080, 1366x768, 1280x800 and 390x844
  verified controls, focus/search, zero horizontal overflow and failure handling.
- See docs/STEP20-REVIEW.md, docs/STEP20-MEASUREMENTS.json and step20 screenshots.
  The allowlisted Windows ZIP is rebuilt under dist with a SHA256 sidecar; final
  documentation serialization preserves byte-identical native-tested runtime.
  Original-token, debug-instrumentation and user-config exclusion scans pass.
- Local implementation commits: 3e32504, fc4dea8, 05b7e0a, 087980c, 683293a.
  No push, tag or publication. Stopped after Step 20.


## Post-Step-20 simplification ? Ships removed (completed 2026-11-17)

- Removed Ships/Vessels from the active provider tree, layer catalog and manager,
  globe rendering/picking, Inspector, feed counts/status, search placeholder/results,
  analytics and timeline wording/data. Four remaining layers use the existing UI
  spacing; the empty planned-layer container and unused ship icon are removed.
- Retained AIS/AISHub/AISStream modules, fixtures, bounded-history implementation
  and tests. Backend activation now lives in an isolated optional module; no router
  is registered and no Live/Demo pool or history read imports/creates AIS providers.
  Shared loopback checks moved to app/local_access.py without broadening access.
  Fresh-interpreter tests prove existing AIS environment values cannot activate it.
  Legacy API tests mount their own isolated FastAPI app rather than the product.
- Old enabled vessel preferences are ignored, produce no requests and do not block
  HD. The tracking-imagery policy now considers aircraft/satellites only. Windows
  DPAPI, credential Settings controls and the configured packaged origin at 8002
  are preserved. No credentials, dependencies or system settings were changed.
- Updated current README, live-data/configuration/release instructions and .env
  examples; moved historical Step 9 setup notes into docs/ARCHIVED-AIS.md with an
  explicit disabled status. Historical Step 20 evidence is marked as superseded
  for current feature scope. No maritime tracking or other Step 21 work started.
- Frontend lint, strict TypeScript, format, 224 tests/42 files and production build
  passed. Initial format warnings in two edited files were corrected and rechecked.
  Backend Ruff lint/format and 286 tests passed (two opt-in tests skipped). Existing
  Cesium large-chunk and two backend deprecation warnings remain.
- Real Chromium verified 1920x1080, 1366x768, 1280x800 and 390x844: exactly four
  layer rows/advanced controls, no overflow or unused row; aircraft/satellite search,
  Inspector/follow/orbit, coordinate search/bookmark, four-category analytics,
  timeline/playback and Offline/Demo all passed. Fixtures were explicitly Demo;
  this is not a new live-provider coverage/performance claim. No AIS requests or
  page errors occurred with the old vessel preference enabled.
- Development HD loaded 93 real aerial tiles and restored after refresh with the
  old vessel preference true. Fresh packaged runtime loaded 280 aerial / 27 terrain
  responses, restored after refresh/restart on port 8002 and passed all four sizes.
  Native Windows ZIP tests passed 19/19: offline Setup, Start, assets/health,
  no maritime OpenAPI route, retired-route 404, graceful shutdown and port release.
  Final documentation serialization preserves all 407 native-tested runtime/wheel
  members. Original-token and QA-debug exclusions, CRC and manifest are checked.
- Evidence: docs/SIMPLIFICATION-REVIEW.md, SIMPLIFICATION-MEASUREMENTS.json and
  simplification screenshots. Rebuilt dist/ATLAS-v0.2.0-Windows-Local-Preview.zip
  retains a SHA256 sidecar. Local implementation commits: d6777fa and a283634.
- Recommended next milestone only: persistent tracking history and saved
  aircraft/satellite investigations, within provider licensing/retention bounds.
  Current process-local history disappears on restart, limiting existing trails,
  timeline and investigations. No implementation of that recommendation included.
  No push, tag or publication.


## Step 21 - Aircraft coverage and positioning (completed 2026-11-17)

- Diagnosed the apparent cluster before changing behavior: fixed initial Home
  focus at 47 N, 8 E, regional 180-NM request clipped to a four-degree box,
  shown at global zoom. Position order/feet conversion were already correct;
  there is no aircraft clustering layer. OpenSky/adsb.lol are primary/fallback,
  not merged. The genuine bug was one shared snapshot returning previous-region
  objects during cooldown; camera timers could also fire during follow/slow drags.
- Added settled, debounced viewport-center candidates with explicit Refresh Region,
  pole/dateline guards and no invented sky focus. Global zoom never scans many
  regions. The committed box stays pinned during follow and polls every four
  minutes; manual motion pauses loads. Same-region selection persists; leaving
  coverage/expiry stops follow honestly. Old region markers clear on a switch.
- Eight bounded region snapshots, serialized provider/deduplication and shared
  history preserve provenance. A new uncached region during cooldown is empty
  with a wait message. Compact layer-row bounds, count, source, last success,
  quota/backoff and stale/rate-limit states distinguish regional coverage.
- Reviewed official adsb.lol 500/day/IP access/ODbL terms and 250-NM schema maximum,
  and OpenSky OAuth/area-credit limits. Persisted per-user SQLite reservations cap
  local requests at 480/day UTC across processes/restarts, share a three-minute
  minimum, fail closed and persist 429 Retry-After (seconds/HTTP date). Other
  apps sharing the IP remain outside local accounting. No new dependencies,
  credentials, endpoint rotation, default-port or system-setting changes.
- Real queries: London 51 N/0 E returned 274 raw / 150 displayed; Delhi 29 N/77 E
  20 / 16; Dallas 33 N/-97 E 525 / 326. Every displayed identity/coordinate and
  altitude matched raw provider data and rendered Cesium positions; all were
  geographically distinct, max numeric horizontal error below 2.2e-14 degrees.
  Switching regions removed previous markers; cooldown did not mislabel old data.
- Real a1427f follow stayed selected across source observations 277.004 seconds
  apart, retained two real samples and kept polling pinned to Dallas. Found the
  old four-minute trail gap cutoff incompatible with polling latency; extended
  recorded-segment tolerance below five minutes, preserving jump/dateline/outage
  guards. Actual retained points rendered as a two-vertex trail. No extrapolation.
- Full frontend lint/typecheck/format/build and 228 tests/44 files passed; final
  trail correction passed all 27 affected tracking tests plus lint/build/format.
  Backend full Ruff/format and 290 passed/2 opt-in skips; region/provider regressions
  passed after metadata clarification. Expanded ZIP guards/native suite 22/22
  passed from the final trail-fix runtime, with new fresh extraction, all 19 offline
  wheels, Setup/Start, assets, graceful Ctrl+Break shutdown and port release.
  Existing Cesium chunk and two backend deprecation warnings remain.
- Chromium checked all four viewports, focus, overflow, dragging, antimeridian,
  extreme global zoom and looking into space. Development/extracted-production
  Demo regressions cover aircraft/satellite follow, orbits, weather/earthquakes,
  search/bookmarks, analytics, timeline and modes. Production synthetic CSV and
  GeoJSON downloads passed. Live controls used cache-only responses to conserve
  quota; real-provider checks are recorded separately. No normal-flow page errors.
- Saved DPAPI HD configuration and terrain survived refresh: development 116 aerial
  / 104 terrain responses; final fresh-extracted app automatically used preserved
  port 8002 and returned 100 aerial / 104 terrain responses. Tracking layers were
  disabled for HD per existing imagery terms; token/settings stayed intact.
- Instrumented updated app made five successful observation GETs, plus one direct
  diagnostic and two normally spaced unchanged-app baseline captures (eight
  total). No live 429; quota exhaustion, restart, date/seconds Retry-After and
  fail-closed behavior are mocked tests. Before/after screenshots and aggregate
  evidence are in docs/STEP21-REVIEW.md and STEP21-MEASUREMENTS.json. No raw feeds,
  credentials, quota ledger or user configuration enter Git/ZIP. QA globals are
  test-browser injections and never enter frontend bundles.
- Windows ZIP/checksum rebuilt at the existing dist path; final evidence-only
  serialization preserves 409 native-tested runtime/wheel members. Implementation
  commits 8cfde8f and 219ed7d; final evidence/package commit is in the completion
  response. All owned browsers/servers closed; no listeners on 5173/8001/8002 or
  temporary 8004/8005. No push, tag, publication or next milestone.

Limits: regional volunteer coverage, fixed cell/500-object cap, shared-IP quotas,
process-local history, session-local chosen region and no aircraft chasing outside
it; OpenSky successful live access and real weather were unconfigured. Existing
satellite prediction/freshness, imagery rights and redistribution-license limits
remain. No physical-device/cross-browser, remote-CI or long-duration GPU claim.
Stopped after Step 21.


## Global Intelligence Layers — completed 2026-11-19

- Reviewed root instructions, existing modified tracking-library work and ARGOS
  ATLAS public product documentation. Used high-level ideas only; no ARGOS code,
  design, assets or datasets reused. Existing work was preserved and not committed.
- Bundled 5,282 OurAirports large/medium airports and 1,081 Natural Earth ports,
  with source URLs, UTC retrieval and download hashes; explicit map-area query,
  400-per-catalog cap, source details, filtering/locate and Cesium marker picking.
- Added 22 official NPS viewer links without media embedding or guessed camera
  coordinates. Opt-in NASA EONET covers selected open events from the past 30 days,
  latest Point only; 200-event/2-MB cap, 15-minute shared backoff, 429 Retry-After,
  timestamped stale/offline retention, honest empty/errors and no invented Demo.
- Full frontend 236 tests / 47 files, lint/typecheck/format/build passed; final
  layout additionally passed 39 affected tests and checks. Backend 318 passed /
  two opt-in skips; Ruff lint/format passed. Native ZIP suite 30/30 passed after
  using a short extraction path to avoid legacy MAX_PATH. Development/extracted
  production Chromium passed four sizes, keyboard/picking/modes and no page errors
  or overflow. Extracted production used port 8002 and released it on shutdown.
- Existing four layers, Cesium UI, Step 21 aircraft regions/quotas, DPAPI/HD policy,
  offline imagery and Windows packaging remain. No new dependency/key, vessel
  activation, push, tag or publication. Existing deprecation/chunk warnings remain.
- Usage, source assessment, actual evidence and limits: docs/GLOBAL-LAYERS.md,
  GLOBAL-LAYERS-REVIEW.md, GLOBAL-LAYERS-MEASUREMENTS.json and global screenshots.
  Commits 178605f and cffc595 precede the final documentation/packaging commit.


## Step 23 — Global Intelligence Experience (completed 2026-11-19)

- Audited 13 modified/24 untracked Step 22 paths before implementation. Preserved
  all work; 34 files remain byte-identical and three shared files integrate owned
  changes without committing prior library work. Added release-source reconciliation.
- Unified local grouped search across static catalogs, 243 place names and loaded
  four-layer intelligence/hazards/camera viewers; local coordinates, keyboard
  selection, explicit optional geocoder and source attribution. No provider typing calls.
- Zoom-aware geographic clusters, viewport filtering, hover/selection labels,
  tracking pick priority, reused entities and throttled follow-camera updates.
  Added 200-km nearby context and explicit regional overview/aircraft refresh.
- Added 11 sourced GeoNet camera views, retained 22 unlocated NPS links and two
  official directories. Corrected and regression-tested camera text encoding.
  Natural hazards retain source/date/approximation labels, filters, cached stale
  inspection, shared backoff and Offline behavior. No vessel activation or new deps.
- Frontend full 242/48 files, lint/TS/format/build passed; final affected 29 passed.
  Backend 326 passed/two opt-in skips; final metadata 15 affected passed; Ruff passed.
  Native final ZIP 33/33 passed. Production/extracted Chromium passed four sizes,
  real cluster selection, Delhi/context/search/follow/overview, camera/hazard and
  Offline flows. Authorized HD/terrain and protected credentials survived reload/
  restart; original credential bytes stayed unchanged. Existing warnings remain.
- Benchmarked full 6,374 references and the explicitly synthetic 350-aircraft
  fixture with other layers. Actual measurements, screenshots and limits are in
  docs/STEP23-REVIEW.md and STEP23-MEASUREMENTS.json. Reconciled Windows ZIP rebuilt;
  final docs preserve all 420 native-tested runtime/wheel/launcher members.
- No push, tag, publication or work beyond Step 23. Existing library work remains
  uncommitted and explicitly disclosed in the release source-state manifest.
