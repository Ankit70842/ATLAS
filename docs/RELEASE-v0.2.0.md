# ATLAS v0.2.0 — Live data local preview

The current post-Step-20 preview removes Ships/Vessels from UI, startup, search,
analytics and timeline. Existing AIS code is retained but disconnected; environment
values cannot enable it. This is a simplification follow-up, not Step 21.

Step 20 adds compact aircraft/satellite Follow controls, selected-only recorded
trails and SGP4 altitude orbits. Search loaded callsigns/ICAO24 and names/NORAD IDs.
Exit or manual camera movement restores navigation without resetting the view.
Follow reports old/unavailable data honestly; no flight routes or telemetry are
invented. See [tracking verification](STEP20-REVIEW.md).

Bing's terms restrict asset tracking. ATLAS uses EOX while aircraft or satellite
layers are enabled, including Demo. Disable both for saved HD exploration;
your DPAPI token and restricted packaged origin on port 8002 remain unchanged.
Offline uses local imagery. No credentials enter this ZIP.

Step 19 verifies visibly sharper real Bing Maps Aerial imagery through optional
Cesium ion in Zurich, Dallas and Delhi, including matched 1.5 km and 150 m views.
Windows DPAPI per-user persistence, explicit HTTPS and retained credits keep credentials
out of Git, browser storage and the ZIP. Close-camera switching and North-up
preserve position; local/global fallbacks and minimalist UI remain. World Terrain
metadata/tiles, repeated switches, rapid zoom, Offline and blocked tiles are
browser-verified. Detail/vintage vary; no uniform worldwide building detail or
current/live imagery claim. Token persistence now survives refresh/restart using
user-specific configuration outside the ZIP; no original-token read API.
[Protected setup and port selection](LOCAL-ION-CONFIG.md) preserve restricted
origins. See [Step 19 review](STEP19-REVIEW.md).

Step 18 adds selectable EOX Sentinel-2 cloudless 2016 satellite imagery, visible
CC BY 4.0 attribution and fair-use limits, optional ion World Terrain with ellipsoid
fallback, provider disposal on basemap switches, stationary-only hover picking,
30 km search framing and visible loading/fallback feedback. Local NASA and Natural
Earth remain; no restricted online imagery is bundled. No direct Google dependency
or photorealistic buildings were added. See [Step 18 review](STEP18-REVIEW.md) for
current evidence, screenshots and honest first-pan limits. Earlier Step 16/17
verification below remains historical evidence.

Step 17 refreshes this local preview with a globe-first workspace, floating rail,
compact search, five-layer manager, collapsed Inspector, expandable UTC timeline,
responsive sheets and bundled NASA Blue Marble. Home now fits the shorter canvas
dimension at 12,500 km. Existing providers, modes and investigation features remain.
See [Step 17 review](STEP17-REVIEW.md) for current screenshots, architecture,
measurements, verification and imagery decisions. The Step 16 evidence below is
retained as prior provider/launcher evidence, not a new Step 17 test claim.

Step 16 adds persisted Live/Demo/Offline modes, independent automatic layer startup,
a compact four-layer manager, regional aircraft fallback, camera-focused weather. The home globe now faces central Europe at
15,000 km at that milestone. Existing search, timeline, Inspector, analytics, exports, clustering,
filters, bookmarks and offline Natural Earth remain.

No tag, public release, push, new project license, Google map dependency or bundled
live dataset is part of this delivery. The absent project-wide license remains an
owner decision before public redistribution. Provider terms remain independent.

Read [LIVE-DATA.md](LIVE-DATA.md) for access/coverage/quota details and secure
weather configuration. Read [LOCAL-PREVIEW.md](LOCAL-PREVIEW.md) for
Windows setup/start/stop instructions. Setup installs 19 pinned runtime wheels
offline; Windows x64 CPython 3.12 is still required. Node 22.17+ is build-only.

Live aircraft (adsb.lol), CelesTrak stations and USGS need no key within provider
limits. Weather needs the retained non-commercial-use confirmation; no key is
needed for that eligible free API. OpenSky needs its existing license/OAuth configuration. No
authenticated OpenSky or ion success is claimed without access.
Esri was investigated and deferred because unrestricted authorization was not
established. All real-data export holds remain except the existing USGS allowance.

## Verification evidence

- Frontend: final lint, strict TypeScript, formatting, **179 tests / 32 files**,
  and production build. Unit providers are mocked. The selected-weather-location
  regression also passed in the actual packaged browser: explicit coordinates
  remained pinned after the camera flight; Follow camera focus restored sampling.
- Backend: final full **251 passed / 2 skipped**, including **20 live-activation
  cases** and the service-error reconnect regression. Ruff lint/format and `pip check`
  passed. Existing Starlette/httpx and AnyIO deprecation warnings remain visible.
- Actual production ZIP extracted to a new path containing spaces. Setup installed
  all **19 wheels offline**, manifest SHA256/ZIP CRC checks passed, and the actual
  extracted Start launcher served the production frontend and Cesium assets.
  The final rebuilt ZIP passed **15 native release tests**, including actual
  offline setup, `pip check`, production assets, graceful shutdown and a free port.
- Installed Chrome against that extraction, without manually refreshing layers:
  **154 regional aircraft, 17 satellite predictions, 185 earthquakes and one
  Open-Meteo model sample**. Counts naturally vary; a later aircraft check returned
  155. These were actual provider responses, not intercepted fixtures. Weather was
  enabled only in the non-commercial QA process. The initial Sahara test returned
  a legitimate empty aircraft result and correctly showed LIVE/zero.
  The later final visual snapshot showed **150 aircraft / 17 satellites / 187
  earthquakes / one model sample**, with source attribution visible.
- CelesTrak was downloaded once into the checkout (17 real Stations predictions).
  The extracted-package check carried that local cache/guard forward, outside the
  ZIP, to honor the two-hour upstream cooldown. Packaged predictions used those
  real elements; no second download or guard bypass is claimed.
- Real aircraft focus and **canvas click** reopened its Inspector with identifier,
  callsign, source, observation age, altitude, speed, heading and vertical rate.
  Explicit Demo loaded synthetic
  layers; shared UTC playback worked. Offline selection persisted across reload.
- Desktop/laptop/mobile **1440x900, 1366x768, 390x844**: compact manager, one-click
  switches, disabled Offline refresh, keyboard Escape/focus return and no document
  overflow. Screenshots were inspected. No normal-flow page/console errors.
  Two harness assumptions were corrected (Pause playback label and an init script
  resetting preferences on reload); these were not application failures.
  Final weather verification blocked external browser HTTPS and used explicitly
  labelled Demo data, with zero external requests or console/page errors. Its
  first assertion reached an older owned preview because the launcher reused the
  occupied port; stopping that server and checking the exact served build resolved
  the harness error. No weather-pin failure remains in the rebuilt application.
- Resource bounds are implemented: camera-cell debounce, shared provider
  cooldowns/locks, periodic refresh cancellation, 32 weather cache cells, bounded
  aircraft/satellite/event/contact counts, WebSocket frame/queue caps and leased
  shutdown. No measured speedup or GPU/FPS/heap benchmark is claimed.
- Shell bundle **356.81 kB / 108.42 kB gzip**, lazy Cesium **4253.18 kB /
  1143 kB gzip**; the existing >500 kB warning remains unsuppressed.

[Verified live globe](screenshots/step16-live-globe.png) ·
[Compact live layer manager](screenshots/step16-live-layers.png)

See the repository's PROGRESS.md for final archive/shutdown and commit details. No
remote CI, authenticated OpenSky/ion or public-release verification is implied.

## Remaining limits

- Aircraft are regional observations refreshed conservatively, not worldwide
  radar coverage or smooth invented flight paths. IP quotas are shared by other
  applications; multiple backend processes must respect the same allowance.
- Only CelesTrak Stations is currently supported. Predictions depend on orbital
  element age; the persisted guard and non-200 review halt remain in force.
- Earthquakes are latest catalog revisions, capped at 1000 events. A successful
  empty result is valid; long windows can truncate.
- Weather is a small set of model-current estimates. No live weather historical
  archive, forecast animation or continuous global weather raster is provided.
- Offline retained observations/weather are process-local and can be empty after
  restart. Demo remains an explicit synthetic choice; no service worker is added.
- Production Cesium remains a large lazy chunk; its existing build-size warning
  remains visible. No GPU/FPS/memory benchmark or high-density stress claim.
- This is a loopback-only personal preview, not a production monitoring, emergency
  warning or navigation service. No cross-browser/physical-mobile/screen-reader
  verification or remote-CI result is claimed.
- Deep extraction paths can exceed this Windows machine's legacy path-length
  limit during Python ensurepip. Use a short writable extraction path; spaces are
  supported. System settings are unchanged.


### Step 21 aircraft coverage update

Aircraft navigation now proposes one settled camera region; **Refresh Region**
queries it explicitly. Regional caches cannot return a different region's
observations during cooldown. Pinned four-minute polling preserves follow,
recorded trails tolerate normal polling latency, and persistent per-user quota
accounting/backoff respects the limited keyless provider. Coverage, source,
count, bounds, freshness and wait/rate-limit status remain in the layer manager.
Real London/Delhi/Dallas positioning and the fresh Windows ZIP are verified;
see [Step 21 review](STEP21-REVIEW.md) for counts, screenshots and limits.
