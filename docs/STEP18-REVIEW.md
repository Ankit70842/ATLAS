# Step 18 — Earth imagery and navigation

Step 18 preserves the Step 17 interface, version 0.2.0 and the existing provider,
history and export semantics. No dependencies were added. No push, tag or release
publication is authorized. Completed verification and archive details are below.

## Imagery and permissions

**Added optional EOX Sentinel-2 cloudless 2016**, under CC BY 4.0. The provider's
[FAQ](https://cloudless.eox.at/documentation/faq) explicitly permits embedding this
vintage in personal and commercial applications using the public service, subject
to attribution, reasonable traffic and fair use, without an uptime guarantee.
[Pricing](https://cloudless.eox.at/pricing) permits direct application integration.
The official [WMTS capabilities](https://tiles.maps.eox.at/wmts/1.0.0/WMTSCapabilities.xml)
identify `s2cloudless_3857`, its CC BY 4.0 license and tile template. ATLAS uses
HTTPS, visible Cesium credits, levels 0–14, ordinary browser caching and visible
tile requests only. No bulk fetching, offline packs, persistent tile cache,
restricted tile assets or tile redistribution was introduced. Free public access
does not mean unlimited traffic. Newer EOX vintages have different restrictions;
they are deliberately not used. The 2016 mosaic is historical, roughly 10 m land
imagery, not live observations, sub-metre aerial detail or 3D buildings.

**Esri remains deferred.** The current [service documentation](https://developers.arcgis.com/documentation/mapping-and-location-services/mapping/basemaps/introduction-static-basemap-tiles-service/)
requires an account and authorized token. Its [terms index](https://developers.arcgis.com/documentation/terms-of-use/)
also points to product and dataset-specific conditions. No suitable authorization
for this standalone app's anonymous legacy World Imagery endpoint was established.
An HTTP response alone is not a grant. Attribution and caching/offline rights
depend on the authorized product/content; ATLAS neither requests nor packages Esri
tiles. This is an integration decision, not a claim that Esri prohibits every free
use. An owner with an appropriate entitlement can revisit it.

The requested [reference project](https://github.com/bilawalsidhu/gods-eye-view)
demonstrates separate imagery, terrain and credential-dependent photorealistic
stacks. Its use of a keyless Esri endpoint does not establish ATLAS's permissions.
No reference implementation was copied. NASA, Natural Earth, OSM and optional ion
remain available; the default remains a credential-free local NASA globe.

## Terrain and optional ion

**Historical Step 18 instructions below:** Step 19 replaces build-time token
configuration with tab-only token entry in Settings, also usable in the clean
Windows ZIP. Follow [current setup](STEP19-REVIEW.md), not the old `VITE_*` build
workflow.

Settings offers opt-in **Cesium World Terrain**, asset 1, with an ellipsoid during
initialization, a 12-second deadline, failure fallback and generation guards for
late responses. Tile errors stop retrying. Turning it off or entering Offline
restores the ellipsoid without moving the camera. Listeners and timers are removed
on teardown. No global default ion credential is mutated.

Aircraft and satellites retain their source absolute altitude coordinates; they
are never raised by terrain height or reinterpreted as ground-relative positions.
Existing source vertical-datum/uncertainty limitations remain, particularly for
barometric aircraft altitude. Earthquake surface symbols and weather points clamp
to terrain; weather footprints use ground geometry. Quake catalog depth is still
an Inspector measurement, not a below-ground marker height. Authenticated terrain
visuals and altitude-datum agreement remain unverified without credentials.

To configure a personal eligible account:

1. Read the current [ion plans](https://cesium.com/platform/cesium-ion/pricing/)
   and [terms](https://cesium.com/legal/terms-of-service/). The free Community plan
   is for eligible personal/non-commercial individual use and evaluation, with
   quotas. Review the account dashboard; no unlimited-use guarantee is implied.
2. Follow the [official quickstart](https://cesium.com/learn/cesiumjs-learn/cesiumjs-quickstart/),
   add required assets to the account, and create a public **read-only** token in
   Access Tokens. Restrict it to the required assets and intended loopback origins.
   Do not use a private administration token.
3. In the repository root's untracked `.env`, set
   `VITE_CESIUM_ION_TOKEN=your_public_read_only_token`. Restart development or make
   a personal local build. Vite embeds it in browser code; it is not a secret.
4. Select Settings → Online aerial (ion), or enable Elevation terrain. Failures
   remain visible under Map sources & legends. Re-select to retry.

The release build ignores local `.env` and removes `VITE_*` inputs. Release ZIPs
contain no configured token; there is no runtime token-entry UI in the ZIP. Never
redistribute a personally credentialed build as the clean preview archive.
No local ion token was configured during this verification. Authentication success
is **not verified**; unit tests mock success/rejection/stale completion.

[World Terrain documentation](https://cesium.com/learn/cesiumjs-learn/cesiumjs-terrain/)
describes the legitimate terrain source. Google Photorealistic 3D Tiles are
available through eligible ion accounts within plan quotas; this route does not
require a direct Google Maps billing integration. The current pricing page lists
1,000 root tiles/month for Community. They remain **unimplemented and unverified**
here without an eligible configured account. There is no mandatory Google Maps
dependency. EOX remains useful satellite imagery without elevation or buildings.

## Navigation and ownership

Basemap switching removes the prior optional provider instead of keeping hidden
layers and textures. Only local Natural Earth and one selected imagery provider
remain owned. Metadata that finishes after an Offline switch cannot attach.
Already dispatched requests may finish; no new online tiles are scheduled by the
offline provider. Switching never calls the camera or replaces the viewer.

CPU profiles showed `Scene.pick` entering the offscreen draw path during the
previous mouse-move handler. Hover now coalesces to one pick after 100 ms of pointer
inactivity, cancels on wheel/pointer leave, and suppresses picking throughout drag
and camera movement. Click/drill picking remains immediate. Pointer-up/cancel,
camera events, timers and listeners are cleaned up. This removes demonstrated
unnecessary work, not proof of the root cause of the earlier intermittent stall.

Search now frames a location at 30 km instead of 120 km. Home, North-up, rotation,
tilt and the existing bounded smooth zoom/fly-to controls retain their behavior;
reduced-motion flights remain immediate. No unmeasured inertia tuning was added.
A quiet loading/fallback notice is visible outside the collapsed source legends.
The globe still starts with local imagery and its existing fitted Home view.

## Actual screenshots

All images are ATLAS Chromium captures. No reference images or copied live markers.

- [Step 17 desktop](screenshots/step17-desktop.png), [Step 18 orbit](screenshots/step18-after-orbit.png).
- Matched 30 km Zurich view: [NASA before](screenshots/step18-before-city.png),
  [EOX after](screenshots/step18-city.png). This compares providers in Step 18,
  not a claim that Step 17 had the new search framing.
- [Continental](screenshots/step18-continent.png), [close at 3.5 km](screenshots/step18-close.png),
  [offline local fallback](screenshots/step18-offline.png).
- [Real populated globe](screenshots/step18-live.png), [real source counts](screenshots/step18-live-layers.png).
  These final captures show 171 aircraft; [mobile live view](screenshots/step18-live-390.png)
  also preserves the separate aircraft and NASA credits.
- Satellite viewport checks: [1920×1080](screenshots/step18-satellite-1920.png),
  [1366×768](screenshots/step18-satellite-1366.png),
  [1280×800](screenshots/step18-satellite-1280.png),
  [390×844](screenshots/step18-satellite-390.png).

EOX genuinely resolves the Zurich airport, lakes, road corridors and urban pattern
that the single NASA composite cannot. At very close zoom it is still soft. The
minimal floating interface, fitted Earth, focus behavior and local source credits
are preserved. The long EOX credit stays visible at desktop and wraps on mobile.

## Measured performance

Installed Chrome on the same Windows laptop, 1366×768, production builds, fresh
contexts, three runs per build, five layers disabled, NASA imagery, 2.5 seconds of
animation-frame scheduling around the first 40-step camera drag after local
startup settled. CDP CPU profiles, Performance metrics and long-task observers
were collected. The browser/disk cache was not purged; this is not cold-machine QA.

| Run | Before median / p95 / max ms | After median / p95 / max ms |
| --- | --- | --- |
| 1 | 6.9 / 7.1 / 13.9 | 6.9 / 7.1 / 14.9 |
| 2 | 6.9 / 7.1 / 18.0 | 6.9 / 7.1 / 15.7 |
| 3 | 6.9 / 7.1 / 21.2 | 7.0 / 13.9 / 20.8 |

No ≥50 ms long tasks or GPU-related console warnings occurred in these samples.
Previous Step 17 maxima of 257–305 ms were **not reproduced**. There is no measured
first-pan latency win or evidence that all intermittent stalls are fixed. Scheduling
intervals are not actual draw FPS or GPU timings. GPU driver memory/cost is not
available from these CDP samples.

Sampled CPU stacks under pick functions dropped from **27/22/26** to **7/5/6**;
initial pointer movement can still legitimately hover-pick. Approximate JS heap
used was **16.0–21.3 MB before**, **16.8–22.4 MB after**; no memory reduction or leak
proof is claimed. Page-wide cumulative ScriptDuration before was 0.297–0.304 s,
after 0.126–0.276 s; these totals include startup and are not a causal benchmark.
Both loaded the same local NASA asset. No synchronous provider calls occur in the
pointer handler, and isolated profiles do not implicate entity creation or React
as the first-pan bottleneck. Network/decoding/driver stalls remain possible during
cold or live loading; the measured evidence does not distinguish those causes.

`scripts/profile-step18.cjs` reproduces these samples. Set
`ATLAS_PLAYWRIGHT_MODULE` to an installed Playwright module, optionally
`ATLAS_QA_URL`, and `QA_PHASE=before` or `after`. It writes ignored `.tools` JSON/CPU
profiles and an orbit screenshot. No credentials/live providers are needed.

## Verification and delivery

Node 22.19.0, standard Windows x64 CPython 3.12.16, existing venv, Cesium 1.147.0,
installed Chrome through the existing Playwright runtime. No dependencies changed.

- Frontend lint/typecheck/format/build passed. Full suite: **192 tests / 34 files**;
  an additional terrain viewer-lifecycle regression was then added and passed in
  the **13-test affected viewer suite** (193 unique tests overall). Imagery's nine
  tests and hover regression passed after their relevant edits. Tests mock external
  services; no credentials or live service is required by the unit suite.
- Backend Ruff lint/format and **252 passed, 2 skipped**. Initial elevated pytest
  hit permissions on an existing Windows Temp directory/cache; the rerun used a
  fresh writable repository test directory and passed. Expected skips are Windows
  symlink privilege and opt-in native execution. The latter ran separately.
- **16 native package tests passed**, installing all 19 pinned wheels offline and
  running actual Setup/Start from a fresh outside-repository path with spaces and
  an unrelated working directory. Production HTML/JS/Natural Earth/NASA served;
  shutdown logs and port release passed. Packaging script Ruff also passed.
- `scripts/verify-step17.cjs` passed against the extracted production runtime:
  all four requested viewports, five Demo layers, marker inspection and actual
  canvas picking, keyboard focus, timeline, bookmarks, downloads, reduced motion,
  camera-preserving local basemaps and Offline persistence. Zero normal-flow
  console/page errors. Demo is explicitly synthetic, separate from live evidence.
- `scripts/verify-step18.cjs` passed with real EOX HTTP 200 tiles against that
  extraction: Zurich imagery/credits, all four viewports without overflow, camera
  preservation, city/continental/close views, and blocked-tile Natural Earth
  fallback. At 390 px, visible EOX credit wraps into two lines inside the canvas.
  A separate EOX console/Offline-reload check had **zero warnings, console/page
  errors and new external Offline requests**, even with a saved online preference.
  Requests deliberately aborted during failure testing produce expected errors.
- Real populated run: **165 adsb.lol aircraft**, **17 Stations predictions**,
  **183 USGS earthquakes** (184 on a later permitted refresh), **nine Open-Meteo
  regional model samples**. Weather non-commercial confirmation was enabled only
  in the owned QA launcher environment. Ships stayed off/key-gated. CelesTrak's
  existing cache/guard was carried forward outside the ZIP; no extra element
  download or cooldown bypass. No synthetic data was passed off as observations.
- With the 165 actual aircraft region visibly framed at about 1,730 km, a 2.5 s
  camera sample measured **6.9 / 7.1 / 10.3 ms median / p95 / max**, 361 intervals,
  no long tasks, one canvas, zero console/page errors, JS heap used **49.4 MB**.
  This is one scheduling sample, not a GPU/FPS, long-duration stress or leak proof.
  A separate global populated sample was 6.9 / 7.1 / 8.6 ms, heap 39.0 MB.
- Final extracted-runtime isolated repeat: maxima **7.2 / 27.9 / 20.8 ms**, no
  long tasks or console warnings; heap used 18.8–22.7 MB. These remain variable
  scheduling measurements, not evidence that first-pan stalls are eliminated.
- Final attribution-corrected ZIP repeat loaded **171 real aircraft**, 17 satellite
  predictions, 185 quakes and nine model weather samples. Regional scheduling was
  **6.9 / 7.2 / 21.0 ms**, no long tasks, heap 43.8 MB. Credit rectangles did not
  overlap at all four requested sizes; no document overflow or console/page errors.
  The final EOX regression also passed with zero normal console/page errors;
  four expected console errors came from deliberately blocked tiles.

The first live harness switched modes before the existing 1,200 ms focus debounce
settled and therefore measured Europe (114 then 126 aircraft), not the requested
American location. Corrected timing and inspected request focus `33/-97` verified
the 165-aircraft Dallas run after the existing three-minute guard. No provider
limit was bypassed and no observations were invented. Visual QA also found a
pre-existing live-source/NASA credit overlap; the final responsive placement puts
aircraft attribution on a separate clear line, preserving both credits.

The production build retains the known Cesium >500 kB warning: shell JS **356.32 kB
/ 108.69 kB gzip**, lazy engine **4,257.31 kB / 1,144.55 kB gzip**. Two upstream
backend test-client deprecation warnings remain. No physical mobile, cross-browser,
screen-reader or remote-CI evidence is claimed. No ion authentication, terrain
success rendering, photorealistic 3D or authenticated vessels are verified.

The refreshed `dist/ATLAS-v0.2.0-Windows-Local-Preview.zip` contains the same tested
runtime plus final documentation/screenshots. CRC, every manifest SHA256,
deterministic serialization and exact runtime equality with the native-tested
extraction are checked. The `.zip.sha256` sidecar identifies the final archive.
Public redistribution still needs the owner's project-license decision. No push,
tag, public release or Step 19 work was performed. Owned browsers/launchers are
closed; final commit and working-tree status are reported at completion.

[Machine-readable measurement summary](STEP18-MEASUREMENTS.json) contains timings,
bounded response metadata/counts, viewport geometry and failure evidence, not raw
aircraft records or credentials. Run `scripts/verify-step18-live.cjs` with the same
Playwright/URL environment variables for optional live QA. It uses Dallas by default
(`ATLAS_QA_COORDINATES` overrides it), waits for camera focus and checks at least
150 actual aircraft (`ATLAS_QA_MIN_AIRCRAFT` can change the test threshold). Service
availability varies: a lower count is a test limitation, never permission to invent
observations or bypass provider cooldowns. Weather still needs eligible confirmation.
