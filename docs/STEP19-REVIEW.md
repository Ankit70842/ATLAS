# Step 19 - Verified high-resolution imagery (2026-11-17)

**Configuration follow-up:** the session-only workflow recorded in this visual
review has been superseded by [Windows-protected persistent local configuration](LOCAL-ION-CONFIG.md).
Use that setup guide for current credential storage, refresh/restart behavior,
metadata brokering and per-user preview ports. The comparisons below remain
actual Step 19 visual evidence; original direct-token QA scripts are historical.


**Status: completed in the verified supported-location scope.** The user's local
public read-only ion token successfully loaded real Bing Maps Aerial and World
Terrain. Matched ATLAS screenshots show substantially sharper roads/buildings in
Zurich, Dallas and Delhi. Detail and vintage vary globally; this does **not** claim
worldwide uniform building-level resolution. The token is excluded from Git,
logs, browser storage, built assets and the Windows ZIP. Stop after Step 19.

## Provider decision and legitimate access

Selected **Bing Maps Aerial through Cesium ion, asset 2**, because ATLAS
already uses Cesium and optional ion terrain. This is a historical aerial/satellite
mosaic with geographically varying detail, vintage and coverage. It is not live
imagery or 3D buildings. A successful metadata request or tile response would not
by itself prove building-level detail. Actual matched city views below provide
the visual acceptance evidence, independently of metadata/HTTP success.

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
  authenticated terrain metadata/tiles, terrain on/off, rapid HD zoom and repeated
  HD switches now passed in the actual extracted preview. Marker altitude code is
  unchanged (absolute aircraft/satellite heights, surface clamping); precise
  terrain/source vertical-datum agreement remains unverified. GPU costs and
  long-duration high-density behavior remain outside measured evidence.

## Actual visual evidence and measurements

**The image detail is visibly better.** The same 1.5 km cameras that previously
showed blurred EOX blocks now resolve individual buildings, roads, bridges and
rail infrastructure. These are actual ATLAS Chrome screenshots of real service
tiles, not demo imagery, reference-project captures or enhanced/generated images.

| Location, 1.5 km camera height | Before: EOX Sentinel-2 | After: Bing Aerial through ion | Visible difference |
| --- | --- | --- | --- |
| Zurich 47.3769, 8.5417 | [Before](screenshots/step19-zurich-neighborhood-sentinel.png) | [After](screenshots/step19-zurich-neighborhood-ion.png) | Roof outlines, station tracks, bridges and street alignments become distinct. |
| Dallas 32.7767, -96.7970 | [Before](screenshots/step19-dallas-neighborhood-sentinel.png) | [After](screenshots/step19-dallas-neighborhood-ion.png) | Individual roofs, parking layouts, road lanes and vehicles replace blurred city blocks. |
| Delhi 28.6139, 77.2090 | [Before](screenshots/step19-delhi-neighborhood-sentinel.png) | [After](screenshots/step19-delhi-neighborhood-ion.png) | Building complexes, road geometry and landscaped areas become recognizable. |

Genuine matched **150 m** inspection views after fixing close-camera preservation:

| Location | EOX at 150 m | Bing at 150 m | Practical limit |
| --- | --- | --- | --- |
| Zurich | [Before](screenshots/step19-zurich-maximum-sentinel.png) | [After](screenshots/step19-zurich-maximum-ion.png) | Roads, tram tracks and vehicles visible; interpolation still apparent at extreme close-up. |
| Dallas | [Before](screenshots/step19-dallas-maximum-sentinel.png) | [After](screenshots/step19-dallas-maximum-ion.png) | Roof equipment, parked vehicles and plaza details visible. |
| Delhi | [Before](screenshots/step19-delhi-maximum-sentinel.png) | [After](screenshots/step19-delhi-maximum-ion.png) | Clearly better than EOX, but softer at 150 m; zoom out for a sharper overall view. |

150 m is the navigation floor, **not a universal useful/native resolution**.
Native ground sample distance and capture dates are not established by these
screenshots, tile levels or copyright years. Building recognition is verified in
these supported views only. No 3D buildings or live/current imagery claim.

[Measurement records](STEP19-MEASUREMENTS.json) retain the original 24-sample
baseline and 32 valid authenticated provider/scale samples, plus six final matched
150 m samples. The first authenticated harness mislabeled three 1.5 km pairs as
maximum because a coarse basemap's collision floor pushed the camera outward.
Those six invalid maximum samples are explicitly excluded from accepted evidence.
The fix preserves an existing closer camera when changing basemaps and raises its
control floor as the user zooms out. North-up also preserves a close altitude.

The three-city 150 m comparison asserts identical numeric latitude, longitude,
altitude and heading after full loading/telemetry settlement. The search camera
is north-up, straight down (-90 degree pitch); no angle controls are used between
paired shots. At 1.5 km, comparisons come from the same stationary camera in one
session. The original 100 ms camera check missed the delayed collision clamp;
the corrected check waits for settlement. No diagnostic globals are shipped.

| Mode | Visual quality / availability | Measured switch-to-settled range |
| --- | --- | --- |
| NASA Blue Marble | Bundled 2048x1024 composite; global context, no city detail | 428-491 ms (8 samples) |
| Natural Earth | Bundled levels 0-2; offline geography, no close detail | 426-440 ms (4 samples) |
| OSM Streets | Drawn roads/building footprints, not satellite/aerial image detail | 438-973 ms (4 samples) |
| EOX Sentinel-2 | Roughly 10 m historical global mosaic; blurred at close zoom | 759-1,825 ms (8 samples) |
| Bing Aerial via ion | Real detailed imagery in all three tested cities; coverage/vintage/resolution vary | 634-11,583 ms (8 city/global/continental/neighborhood samples) |

These single-run times include modal interaction and settling waits. They are
not pure network latency, cold-cache benchmarks or proof of a rendering speedup.
Delhi's first neighborhood load took 11.6 seconds, near the 12-second deadline;
subsequent loads were faster. High detail costs network/decoding time; no claim
that it is faster than coarse imagery. Final 150 m ion switches took 795/825/1,222
ms in Zurich/Dallas/Delhi; their paired EOX switches took 1,169/942/800 ms.

The authenticated matrix includes real global/continental/city/neighborhood
views: [Bing orbit](screenshots/step19-earth-global-ion.png),
[Bing continental](screenshots/step19-earth-continental-ion.png),
[EOX orbit](screenshots/step19-earth-global-sentinel.png),
[EOX continental](screenshots/step19-earth-continental-sentinel.png).
[Zurich OSM](screenshots/step19-zurich-neighborhood-osm.png) is a cartographic
comparison; [NASA](screenshots/step19-zurich-neighborhood-blue-marble.png) and
[Natural Earth](screenshots/step19-zurich-neighborhood-offline.png) remain coarse.

Real HD views passed at [1920x1080](screenshots/step19-hd-1920.png),
[1366x768](screenshots/step19-hd-1366.png),
[1280x800](screenshots/step19-hd-1280.png) and
[390x844](screenshots/step19-hd-390.png), without overflow. Required ion account
credit stays visible; [Data attribution](screenshots/step19-hd-attribution.png)
retains the Bing logo and Microsoft, Maxar, CNES/Airbus and Mapbox credits from the
actual displayed tiles. Their copyright year does not establish image vintage.
[World Terrain enabled](screenshots/step19-terrain.png) uses real asset-1 metadata
and successful terrain tile responses. Terrain is independent of aerial imagery.

The additional authenticated browser harness is `scripts/verify-step19-hd.cjs`.
`ATLAS_QA_PHASE=packaged` skips previously accepted 150 m captures while checking
production imagery, four sizes, attribution, repeated switching, rapid zoom,
terrain and blocked-tile/Offline fallback. Credentials are read only from the
ignored file and redacted from error/URL evidence. One initial harness used an
incorrect North-up label; another assertion had an encoding error in its expected
terrain text. Corrected targeted checks passed; neither was an app terrain failure.

## Verification and delivery

- Final frontend lint/typecheck/format checks, **206 tests / 36 files**, and
  production build passed after the real-browser camera fix. Existing >500 kB
  Cesium warning remains; no dependency changes.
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
- The populated five-layer Demo regression additionally passed with real ion
  imagery and World Terrain enabled before exercising aircraft/satellite/quake
  picking, Inspectors, timeline, bookmarks/exports, four sizes and Offline. Demo
  positions remain explicitly synthetic; this verifies rendering integration,
  not source observation accuracy. Zero normal-flow console/page errors.
- Final production local-imagery regression: controls ready **317 ms**, NASA
  response complete **860 ms**; populated Demo camera scheduling median/p95/max
  **7.0/14.0/21.4 ms**, 283 samples. With ion/terrain enabled, scheduling was
  **6.9/13.9/20.8 ms**, 291 samples. Runs include warm machine/browser caches and
  are not controlled comparisons or draw FPS; no causal speedup is claimed.
- Real asset-2 metadata/Bing tile and asset-1 metadata/terrain tile responses were
  HTTP 200. Blocked terrain metadata restored the ellipsoid while aerial imagery
  and camera stayed intact. Blocked Bing tiles fell back to local imagery. These
  outages are injected failures, separately recorded from successful real access.
- Updated archive: `dist/ATLAS-v0.2.0-Windows-Local-Preview.zip` and checksum sidecar.
  Documentation/measurements were refreshed after native QA; exact packaged runtime
  equality with the native-tested extraction (406 runtime/wheel files) and
  manifest/CRC/determinism were verified afterward. Owned Chrome contexts and
  all three QA servers are closed; ports 5173/8001/8002 have no listener.
  No push, tag, publication or next milestone.

Known limits: coverage, acquisition dates and native resolution vary; the
three-city evidence does not prove worldwide building detail. Delhi is softer at
150 m, and the first detailed load was slow. User eligibility/quotas and service
availability still apply. No private token is embedded or stored; runtime entry
must be repeated after reload. Exact vertical-datum agreement, long-duration
high-density/GPU/memory behavior, physical mobile, cross-browser, screen-reader
and remote-CI evidence remain unverified. Account-free installs retain local NASA
and optional EOX; the ZIP does not gain HD without the recipient's eligible token.
If another location is still coarse, its source imagery may be the limitation;
an authorized alternative can be evaluated for that location without claiming
uniform resolution. No borrowed credentials, tiles or default shared token used.
