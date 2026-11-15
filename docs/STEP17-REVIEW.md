# Step 17 - Minimalist globe redesign

Completed 2026-11-15 on main, starting from a clean Step 16 checkout. Version stays
v0.2.0; this is a refreshed Windows Local Preview. No push, tag, publication,
project license grant, new external credential requirement or next milestone.

## Visible result and architecture

[Before at 1366x768](screenshots/step17-before.png) and
[after at 1366x768](screenshots/step17-1366.png) show the same application with
explicitly synthetic fixtures. [1920x1080](screenshots/step17-desktop.png),
[1280x800](screenshots/step17-1280.png), [mobile](screenshots/step17-390.png),
[floating layers](screenshots/step17-layers.png),
[mobile sheet](screenshots/step17-panel-390.png),
[aircraft](screenshots/step17-aircraft.png),
[satellite](screenshots/step17-satellite.png),
[earthquake](screenshots/step17-earthquake.png) and
[playback](screenshots/step17-timeline.png) are actual production-browser captures.
[Live source status](screenshots/step17-live.png) is separately identified real data.

The 1366x768 canvas grew from 1244x390 to 1366x740. The globe owns the workspace;
its Home silhouette fits roughly 77% of the shorter canvas dimension instead of
being cut off. Floating UI can cover the canvas without changing its geometry.
Mobile preserves a fully visible Earth, accessible controls and a scrollable sheet.

`App` retains the provider/context tree and investigation actions. `Sidebar` is a
compact rail with native-button keyboard behavior and hover/focus tooltips; its
explicit expansion preference remains. `cinematic.css` supplies the focused
presentation layer over shared tokens/primitives. There are no added dependencies.
`Modal` supports a nonmodal desktop layer panel while preserving modal focus traps
and focus restoration for search/settings/mobile. Inspector starts collapsed;
aircraft identity and provenance sit below primary measurements. Existing category
Inspectors retain source, timestamps, uncertainty and units. Timeline keeps its
shared model, with a small strip and disclosed advanced controls. A separate UTC
clock updates once per second without rerendering the entire provider tree.

Cesium initialization, imagery, camera fitting, throttled hover picking and
resource ownership stay in `features/globe`. Resize adjusts projection to fit the
shorter dimension. Switching panels or basemaps never recreates the viewer or moves
the camera. Aircraft use directional silhouettes and optional 650 ms arrival
tweens only between actual fresh consecutive observations, with a 60-second gap
limit and a 400 m/s plus 1 km distance guard. Stale/missing/reordered/implausible
samples snap; historical and reduced-motion views never tween. Animation ends at
the latest observation and is cancelled on removal/destruction. Satellite tracks,
vessel trails/headings, quake magnitude symbols/clustering and weather opacity
continue using their existing bounded renderers; no invented coverage or movement.

## Imagery decision

The default is a bundled, unmodified NASA Blue Marble 2048x1024 historical
composite (about 1.51 MB transferred), with visible NASA/Goddard SVS and Earth
Observatory credit. NASA SVS makes its unqualified still content public domain.
Natural Earth remains selectable and underneath imagery as reliable fallback.
Both work without network or credentials. OSM and optional ion remain opt-in.

The imagery is coarse at close zoom and has no buildings/elevation. It is never
labelled current imagery or photorealistic 3D. Esri was rechecked and deferred:
its current imagery/access documentation requires authorization and attribution;
an anonymously responding legacy endpoint is insufficient authorization. No Esri
request or restricted imagery download was introduced. Cesium OSM Buildings is
account-dependent vector building geometry, not photorealistic buildings. Google
photorealistic tiles require billing/API setup; no mandatory paid service was added.
See [NOTICES](NOTICES.md#step-17-imagery-review-2026-11-15) for primary-source links,
full credit, source URL, usage terms and the NASA asset SHA256.

## Verification actually run

Node 22.19.0, Windows x64 CPython 3.12.16, CesiumJS 1.147.0, installed Chrome via
Playwright. Unit external services are mocked; browser Demo uses actual local API
fixtures, never relabelled live. No cross-browser, physical-device, screen-reader,
GPU FPS/memory, high-density stress or remote-CI claim.

- Frontend lint, strict typecheck, formatting, **187 tests / 32 files** and production
  build passed. Tests cover navigation/panel state, five switches, retained viewer,
  collapsed history and compact playback, preference validation, NASA offline
  fallback, bounded aircraft transitions/cancellation and existing data semantics.
- Backend Ruff lint/format, packaging-script Ruff and **252 passed / 2 skipped**.
  Default skips are the existing Windows symlink privilege restriction and opt-in
  native release execution. Two existing Starlette/httpx and AnyIO warnings remain.
- **16 native release tests passed** with the actual rebuilt ZIP, freshly extracted
  outside the checkout into a short temporary path containing spaces. Setup and
  Start executed from an unrelated directory. Setup installed 19 bundled pinned
  wheels without downloads; pip check passed. Production HTML/JS, Natural Earth and
  the new NASA image served successfully. Ctrl+Break produced shutdown/process-
  finished logs and the owned port was released. An earlier elevated invocation emitted a pytest cache-permission warning;
  the final repeat used a writable temporary cache and passed all 16 without it.
- Final installed-Chrome pass used that installed extraction and actual Start
  launcher, with exact index.html identity checked. At **1920x1080, 1366x768,
  1280x800 and 390x844**, canvas spans available width, no horizontal overflow,
  panels are usable, and switches accept keyboard focus. Screenshots were inspected
  for open/collapsed states, markers, clipping and credits. Mobile attribution
  overlap and excessive layer-row spacing were corrected before this final pass.
- Five Demo layers, enable/disable, aircraft/satellite/quake inspection, actual
  aircraft canvas picking, play/pause/scrub/speed, coordinate fly-to/bookmark,
  local basemap switching with unchanged camera altitude and Offline persistence
  passed. Search forward/reverse Tab trapping, Escape and trigger-focus restoration
  passed. Reduced motion and the mobile navigation/settings flow passed.
- Regional analytics opened from the rail and exported real browser downloads of
  synthetic CSV (24,115 bytes) and GeoJSON (47,869 bytes), with synthetic labels.
  Existing unit tests retain real-source export holds.
- Normal flows produced **zero console/page errors**. Deliberately blocked OSM tile
  requests produced expected network errors; the actual bounded failure path returned
  to Natural Earth and then recovered to NASA. The separate online OSM attempt was
  still loading at observation time, so successful detailed online imagery is not
  newly claimed. Authenticated ion remains unverified.
- Separate live checkout verification returned **133 adsb.lol regional aircraft,
  17 CelesTrak Stations predictions and 187 USGS events**, without manual refresh.
  Weather honestly displayed CONFIGURATION REQUIRED; ships remained off/key-gated.
  CelesTrak guard/cache was carried into the extracted browser QA outside the ZIP to
  honor its upstream cooldown; no guard bypass or repeated element download.

A final vessel-label correction now distinguishes AISStream from AISHub in the
Inspector (two provider-shaped unit regressions). It changes no geometry or data
behavior; a fresh native ZIP pass and the reusable full production browser regression
cover the corrected bundle.

Some early browser harness assertions used a plural Satellite region name, read
text hidden inside collapsed legends, or reset mode in an init script on reload.
Those harness assumptions were corrected. Final packaged flows passed; no screenshot
of another application or mocked live-data success is presented as evidence.

The reusable production integration regression is `scripts/verify-step17.cjs`.
It requires an installed Playwright Node module and Chrome, plus a running preview.
Set `ATLAS_PLAYWRIGHT_MODULE` to that module's absolute path when it is outside
normal Node resolution; optionally set `ATLAS_QA_URL` (default 127.0.0.1:8002).
Run `node scripts/verify-step17.cjs` from the repository root. It uses an isolated
browser context, selects synthetic Demo data, saves results/screenshots under
ignored `.tools/step17-qa`, closes its browser in finally and leaves server ownership
to the caller. It does not install dependencies or need provider credentials.

## Performance observations and limits

In the final fresh Chrome context against the extracted production build, controls
were ready at **1,166 ms** from navigation. NASA image response completed at
**2,123 ms** relative to page start. This is local-machine/browser-cache evidence,
not a cold-disk or network startup guarantee. The final provider-label rebuild
repeat measured controls at 1,346 ms, NASA response at 2,161 ms and populated
camera scheduling median/p95/max of 7.0/7.1/263.8 ms (257 intervals).

A 2.2-second populated-camera scheduling sample had median **7.0 ms**, p95 **7.1 ms**,
max **257.3 ms** (254 animation-frame intervals). Another populated sample had a
**305.3 ms** maximum. These are browser scheduling intervals, not Cesium draw FPS.
The transient stalls were investigated with layers disabled in the same build:

| Basemap, isolated 2.5 s camera sample | Median | p95 | Maximum | Main-thread long tasks |
| --- | ---: | ---: | ---: | --- |
| NASA Blue Marble | 6.9 ms | 13.9 ms | 97.3 ms | Six, 51-89 ms |
| Natural Earth | 6.9 ms | 7.1 ms | 34.9 ms | None observed |

This identifies heavier initial-camera work in the NASA/populated scenarios, but is
not a matched previous-version benchmark or a CPU/GPU attribution. Occasional first-
pan stalls remain a local-preview limitation. Natural Earth is available for lighter
rendering. No benchmarked speedup or eliminated-stall claim is made; no speculative
performance rewrite was justified by these small samples.

Final shell JS is **354.96 kB / 108.30 kB gzip**, lazy Cesium **4,254.99 kB /
1,143.87 kB gzip**. The existing >500 kB Cesium warning remains visible. There is
one canvas, request-render mode, bounded marker ownership, debounced provider work,
80 ms hover-pick throttling, no animation library and no expensive background blur.

## Delivery and remaining limits

`dist/ATLAS-v0.2.0-Windows-Local-Preview.zip` and its `.zip.sha256` sidecar contain
the production runtime, 19 wheels, imagery notices and review screenshots. The final
documentation-refresh archive is CRC/manifest checked and byte-identical under
repeat serialization; every runtime file is compared with the native-tested
extraction. Documentation/screenshots may be refreshed after native execution.

Source access/quotas, process-local history, offline empty actual data after restart,
uncertainty and export restrictions remain. Authenticated OpenSky/AISStream/AISHub/
ion success is unverified without credentials. The project-wide public license is
still absent. No push, tag, public release or Step 18 work was authorized or done.
Commit hashes, archive checksum and final working-tree status are recorded in the
completion report/PROGRESS. Owned QA browsers and servers are closed on completion.
