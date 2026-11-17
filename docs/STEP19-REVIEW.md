# Step 19 - High-resolution imagery preparation (2026-11-17)

**Status: integration/configuration prepared; visual acceptance PENDING.** The
user selected worldwide imagery through an eligible personal Cesium ion account
rather than regional-only public aerial coverage. No valid token has been supplied
during this verification. No authenticated ion success, HD after screenshots,
worldwide building-level detail or completed Step 19 is claimed. Stop at Step 19.

## Provider decision and legitimate access

Selected **Bing Maps Aerial through Cesium ion, asset 2**, initially, because ATLAS
already uses Cesium and optional ion terrain. This is a historical aerial/satellite
mosaic with geographically varying detail, vintage and coverage. It is not live
imagery or 3D buildings. A successful metadata request or tile response would not
by itself prove building-level detail. Test actual cities before accepting it.

Current official [ion plans](https://cesium.com/platform/cesium-ion/pricing/)
allow eligible personal/non-commercial individual projects and evaluation under
Community, currently 1,000 combined global-imagery sessions/month and 15 GB/month
streaming. These are account/product quotas, not unlimited tile access; check the
account dashboard and current plan before using it. No mandatory paid dependency
was introduced. External distribution/integration may require separate terms;
a personal eligible account does not establish blanket rights for all recipients.
[Terms including third-party content](https://cesium.com/legal/terms-of-service/),
[Bing imagery](https://cesium.com/platform/cesium-ion/content/bing-maps-imagery/)
and the [content usage/attribution guide](https://cesium.com/learn/ion/content-usage-and-attribution-guide/)
apply. Display credits; no bulk downloads, offline tile bundles, custom persistent
cache, scraping, quota bypass or proxy was added. Only Cesium visible-tile
scheduling and normal browser caching are used. No imagery service credentials
are shared between installations.

**Esri is not enabled.** The reference's keyless URL is technically anonymous, but
that is not unrestricted authorization for this standalone Cesium desktop preview.
Esri's [April 2025 official summary](https://www.esri.com/content/dam/arcgisonline/docs/tou_summary.pdf)
conditions non-Esri use on an ArcGIS Online subscription, requires attribution to
Esri/data suppliers, prohibits tile redistribution and systematic harvesting, and
limits offline access to Esri packages/software. Appropriate commercial Living
Atlas licensing may require contacting Esri. The supported developer
[World Imagery endpoint](https://developers.arcgis.com/rest/basemap-styles/service-data/)
is `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=...`.
An entitled account/token and product-specific usage terms apply. No applicable
anonymous grant, universal free quota or proxy/cache entitlement was established.
The newer [Static Basemap Tiles service](https://developers.arcgis.com/documentation/mapping-and-location-services/mapping/basemaps/introduction-static-basemap-tiles-service/)
requires Location Platform/token and does not list satellite imagery itself among
its styles; it should not be confused with the World Imagery map service.

**MapTiler** remains a practical alternative if ion imagery fails the visual test.
It requires an account/key; [Cloud terms](https://www.maptiler.com/terms/cloud/)
allow desktop applications, with free access limited to eligible non-commercial
use and commercial research/development. [Pricing](https://www.maptiler.com/cloud/pricing/)
limits free usage and pauses service at quota; free maps require its logo plus
[content attribution](https://www.maptiler.com/terms/). Resolution/coverage vary.
No account/key was supplied and it was not integrated or visually verified.

Public alternatives investigated: [swisstopo SWISSIMAGE](https://www.swisstopo.admin.ch/en/orthoimage-swissimage-10)
provides 10 cm plains/valleys and 20-25 cm Alps, with [commercial reuse and required source credit](https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices),
subject to excessive-use limits. [USGS Imagery Only](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer)
is a national orthophoto service; [CONUS NAIP is public domain](https://www.usgs.gov/programs/national-geospatial-program/supporting-themes),
with other regions/datasets having different rights/resolution. Neither supplies
worldwide HD. They were not implemented after the user chose worldwide ion.

## God's Eye View: actual source inspection

Inspected public main revision **624c229bc2a86fc1e47ed34c95fc7cefa2ac1676**.
Links below pin that revision. No project implementation code or assets copied.

- [`src/render/cesium/mapImagery.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/src/render/cesium/mapImagery.js):
  `ArcGisMapServerImageryProvider.fromUrl` initializes
  `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer`,
  without token/proxy, with explicit credit and feature picking disabled. Metadata
  and tiles go directly from browser to provider. OSM uses
  `OpenStreetMapImageryProvider` and `https://tile.openstreetmap.org/`.
  Ion aerial/labels resolve the ion asset endpoint and use Bing with explicit
  HTTPS, retaining endpoint and tile credits; other styles use IonImageryProvider.
- [`src/maps/defaultSources.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/src/maps/defaultSources.js)
  and [`src/maps/catalog.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/src/maps/catalog.js):
  default is photoreal if a Google tileset exists, otherwise Esri. Bing Aerial
  asset 2 and labels asset 3 require ion credentials. Esri initialization failure
  falls back to OSM; two imagery tile failures trigger the OSM fallback.
- [`src/maps/controller.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/src/maps/controller.js):
  provider caching, layer replacement, error-listener cleanup and stale/disposal
  guards; fallback recovery backs off from 30 seconds to ten minutes, with a
  60-second attempt bound. The reference uses retries, unlike ATLAS's explicit
  reselect/reconfigure recovery, which does not consume repeated account sessions.
- [`src/maps/attribution.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/src/maps/attribution.js),
  [`src/maps/credits.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/src/maps/credits.js)
  and [`src/render/cesium/globe.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/src/render/cesium/globe.js):
  separate Powered by Esri inline credit, service/source credit and renderer
  credit chain; tile template is the same World Imagery service, `/tile/{z}/{y}/{x}`.
- [`src/render/cesium/mapTerrain.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/src/render/cesium/mapTerrain.js)
  and [`src/maps/keylessTerrain.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/src/maps/keylessTerrain.js):
  ion World Terrain asset 1 with a token; otherwise Re:Earth/Mapterhorn
  `https://terrain.reearth.land/cesium-mesh/ellipsoid`, with ellipsoid fallback.
- [`src/mapStackController.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/src/mapStackController.js):
  builds the source controller with Google/ion credential availability.
- [`src/render/cesium/applicationViewer.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/src/render/cesium/applicationViewer.js)
  and [`src/render/cesium/viewers.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/src/render/cesium/viewers.js):
  Viewer starts with `baseLayer: false`; source controller installs imagery.
  Reference uses its own render governor, imagery look-ahead and atmosphere setup.
  ATLAS retains its existing bounded scheduling rather than importing those systems.
- [`vite.config.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/vite.config.js)
  and [`server/standalone/vite.config.js`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/server/standalone/vite.config.js):
  local provider middleware and credential/environment plumbing; the imagery
  factories above do not use a same-origin tile proxy.
- [`DATA_SOURCES.md`](https://github.com/bilawalsidhu/gods-eye-view/blob/624c229bc2a86fc1e47ed34c95fc7cefa2ac1676/DATA_SOURCES.md)
  claims the classic anonymous Esri endpoint is usable in public apps with
  attribution. Source confirms keyless technical use, **not a permission grant**.
  ATLAS's independent official-terms review does not adopt that legal conclusion.

## Local setup: no credentialed build or archive

1. Review current ion eligibility/terms above and create your own eligible account.
2. Add/authorize **Bing Maps Aerial, asset 2** in the account. For optional World
   Terrain also authorize asset 1. Create a public **assets:read-only** token,
   limited to required assets and intended origins. Never use an administrative
   token. Check current ion token UI for the accepted restriction syntax.
3. Allow the actual loopback origin: development `http://127.0.0.1:5173/`, clean
   preview `http://127.0.0.1:8001/`, or the chosen override such as
   `http://127.0.0.1:8002/`. A URL restriction/asset entitlement failure is explicit.
4. In ATLAS open Change basemap / Settings, expand **Configure high-resolution
   imagery**, enter the public token, and choose **Apply and load aerial**.
   The action explicitly selects ion; camera/viewer and other features remain.
   Offline mode retains local imagery with no remote imagery/terrain requests.
5. The input clears immediately. Token exists in tab memory, including provider
   session objects, without localStorage/sessionStorage or server persistence.
   Reload/closing the tab needs re-entry. **Forget token** removes the active
   online layer and disables ion selection; a full tab close also clears SDK memory.
6. Check Map sources/loading/credits and real image detail. "Configured" means a
   token was entered, not that the provider or HD resolution was verified.
   HD is deliberately not advertised as an available basemap merely for having
   a string in the token input. Online aerial reports that detail varies.

`VITE_CESIUM_ION_TOKEN` is no longer read by the app. Do not put tokens in `.env`
or build inputs. Existing saved ion preferences without a session token fall
back visibly to local imagery. The ordinary clean ZIP now accepts a runtime token,
so no personal credential-bearing rebuild or mandatory paid service is needed.
Browser-public tokens necessarily reach Cesium in browser requests; they are not
private secrets. Restrict them and never commit HAR/console exports containing them.

For local automated QA only, `scripts/verify-step19.cjs` reads an optional ignored
`.tools/step19-ion-token.txt`, fills the same UI, strips credentials/query parameters
from saved evidence, and never includes that file in packaging. Do not paste tokens
in chat. The file must contain only a public read-only token; remove it when done.
Run with the existing Playwright runtime (`ATLAS_PLAYWRIGHT_MODULE` override if
needed). `ATLAS_QA_URL` selects the application URL; `ATLAS_QA_PHASE=workflow`
limits retesting to configuration/failure checks. No credentials required for
unit tests or mocked failure verification.

## Implementation and limitations

- Existing `features/globe` boundary owns token application to imagery/terrain.
  Configuration replaces layers without replacing the Viewer or calling the
  camera. Existing generation guards reject late responses. Forgetting a token
  cancels ownership of old initialization/layers. No default ion credential used.
- `ionAerial.ts` uses the official HTTPS asset-2 endpoint then the documented
  Bing imagery provider with explicit HTTPS; ion-issued credentials and both
  endpoint/tile credit chains are retained. Unsupported metadata fails explicitly.
  The pinned Cesium Bing provider defaults to the page protocol, so localhost
  otherwise asks for HTTP tiles. No globals/private SDK fields were modified.
- Aerial is optional; NASA/Natural Earth/OSM/EOX remain. Startup and existing user
  preferences do not silently change. Live/Demo/Offline semantics remain intact.
- Missing credentials, access errors, quotas and unavailable service use the
  existing local underlay and explicit retry/reselection. No aggressive retries.
  Initialization/pending imagery has a 12-second deadline; later camera tile loads
  receive quiet loading feedback. Cached completion no longer requires a positive
  queue event, avoiding a false timeout on already-loaded local tiles.
- The camera can inspect down to 150 m after aerial tile readiness, retaining
  the existing 1.5 km floor for other basemaps. This is a conservative navigation
  bound, not measurement of native image resolution. Some areas will still
  oversample coarse imagery or use parent tiles. Provider missing-tile handling
  cannot manufacture detail; acceptance must inspect each supported location.
- Terrain remains independent with ellipsoid fallback. Unit lifecycle tests pass;
  real authenticated terrain, marker placement over it, rapid HD zoom, repeated
  HD switching, GPU cost and long-duration behavior remain pending credentials.

## Actual visual evidence and measurements

[Recorded baseline measurements](STEP19-MEASUREMENTS.json) contain 24 provider/scale
samples in running ATLAS, installed Chrome, 1366x768, Demo with all data layers off.
They compare NASA, Natural Earth, OSM and EOX at global, continental and Zurich
city/neighborhood scales; NASA/EOX additionally at Dallas and Delhi. Search puts
city cameras at 30 km, north/down; seven zoom steps reach 1.5 km. Each provider
switch asserts exact unchanged numeric latitude/longitude/altitude/heading via the
dev telemetry store. No camera/Viewer instrumentation was added to production.

Matched close-up **baselines only**, all at 1.5 km and identical camera pose within
each location:

| Location | NASA | EOX Sentinel-2 | Observation |
| --- | --- | --- | --- |
| Zurich 47.3769, 8.5417 | [NASA](screenshots/step19-zurich-neighborhood-blue-marble.png) | [EOX](screenshots/step19-zurich-neighborhood-sentinel.png) | Coarse NASA; EOX has urban pattern but blurred roofs/roads. |
| Dallas 32.7767, -96.7970 | [NASA](screenshots/step19-dallas-neighborhood-blue-marble.png) | [EOX](screenshots/step19-dallas-neighborhood-sentinel.png) | EOX downtown blocks visible; building detail remains soft. |
| Delhi 28.6139, 77.2090 | [NASA](screenshots/step19-delhi-neighborhood-blue-marble.png) | [EOX](screenshots/step19-delhi-neighborhood-sentinel.png) | EOX geography visible; not building-level image sharpness. |

[Zurich OSM](screenshots/step19-zurich-neighborhood-osm.png) resolves drawn roads
and building footprints but is a cartographic map, not an imagery improvement.
[Natural Earth](screenshots/step19-zurich-neighborhood-offline.png) is local coarse
reference geography. EOX [global](screenshots/step19-earth-global-sentinel.png) and
[continental](screenshots/step19-earth-continental-sentinel.png) remain useful.
EOX is approximately 10 m historical Sentinel imagery; NASA is one 2048x1024
composite, Natural Earth levels 0-2. Neither close-up interpolation nor more
rendering pixels can create source detail.

**No ion after images yet.** Maximum-useful-HD-zoom, identical-location HD
comparisons and actual building recognition are pending. The screenshot pairs
above compare existing providers only and are not Step 19 visual success.

UI switch-to-settled times (includes modal interaction and 250 ms settling wait,
not pure network latency, cold cache or a benchmark): Natural Earth 435-454 ms,
OSM 451-592 ms, EOX 436-1,989 ms in this single run. NASA had a 12-second false
readiness timeout in the Dallas city sample, now covered by a cached-completion
regression; that original sample remains recorded honestly as fallback. There is
no measured ion load speed, rendering FPS/GPU improvement or causal performance
speedup claim. Initial baseline harness ended on a collapsed Forget disclosure;
the corrected targeted workflow pass is recorded separately, without claiming
that initial harness completed all checks.

## Verification and delivery

- Full frontend lint/typecheck/format checks, **203 tests / 36 files**, and build
  passed. Subsequent error-guidance/cached-readiness regressions passed with the
  affected imagery/configuration suite (19 tests); 205 unique tests overall.
  Final static checks/build passed after the changes. Existing >500 kB Cesium
  warning remains; no dependency changes.
- Backend Ruff lint/format and **252 passed, 2 skipped**. Existing Windows symlink
  privilege and opt-in native release skips; two existing upstream deprecations.
- Chrome configuration workflow at **1920x1080, 1366x768, 1280x800, 390x844**:
  no document overflow, masked input, cleared input after apply, disclosure,
  Escape focus restoration, no credential browser storage, Forget and reload.
  [Desktop](screenshots/step19-config-1920.png),
  [laptop](screenshots/step19-config-1366.png),
  [compact](screenshots/step19-config-1280.png),
  [mobile](screenshots/step19-config-390.png). Screenshots visually inspected.
- Mocked browser 401/403/429/503 and slow metadata fail to Natural Earth, no
  automatic retry. Offline schedules no new external imagery requests. These
  are failure simulations, not authenticated service evidence. Zero normal-flow
  console/page errors in the baseline and completed workflow runs; expected
  injected-network errors are separated.
- Actual rebuilt Windows ZIP: **16/16 native release tests passed**, fresh
  extraction outside the checkout, quoted path with spaces, unrelated caller
  directory, all 19 wheels installed without downloads, production JS/NASA/
  Natural Earth served, Ctrl+Break shutdown and freed port verified.
- The extracted production preview also passed the existing browser regression:
  five synthetic Demo layers, picking/Inspectors, search/bookmark, timeline,
  synthetic exports, keyboard focus, four viewports and Offline persistence.
  Its new session-token workflow passed separately on the actual extracted build.
  Expected injected failures remain separate from zero normal-flow console errors.
  Repeating only the affected Dallas city EOX/NASA switch twice confirmed the
  cached-completion fix in the final production build, without another timeout.
- Packaged controls ready **1,315 ms**, NASA response complete **2,233 ms**;
  populated Demo camera scheduling median/p95/max **7.0/13.9/20.8 ms**, 296 samples.
  Scheduling intervals are not draw FPS or a matched performance improvement.
- Updated archive: `dist/ATLAS-v0.2.0-Windows-Local-Preview.zip` and checksum sidecar.
  Documentation/measurements were refreshed after native QA; exact packaged runtime
  equality with the native-tested extraction (406 runtime/wheel files) and
  manifest/CRC/determinism were verified afterward. Owned Chrome contexts and
  all three QA servers are closed; ports 5173/8001/8002 have no listener.
  No push, tag, publication or next milestone.

Remaining acceptance work: supply an eligible restricted local token, verify
Bing metadata/actual tiles/credits in ATLAS, capture matched HD after views in
Zurich, Dallas and Delhi (without assuming all have fine detail), assess maximum
useful zoom, compare speed/request counts and terrain on/off, rapid zoom and
repeated switches. If image detail is still insufficient, investigate an eligible
MapTiler account or other properly authorized global provider instead of declaring
success. No token has been fabricated, borrowed or extracted from another app.
