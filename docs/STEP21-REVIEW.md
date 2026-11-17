# Step 21 - Aircraft coverage and positioning

Completed 2026-11-17. Local work only: no push, tag, publication or next milestone.
[Machine-readable verification](STEP21-MEASUREMENTS.json).

## Cause and change

[The diagnosis was recorded before implementation](STEP21-DIAGNOSIS.md).
The concentration was largely expected **regional coverage**, not a coordinate
transformation or aircraft-clustering defect. Home initially queries 47 N, 8 E
while its camera shows much of Earth. adsb.lol returns a 180-NM circle; ATLAS clips
it to a four-by-four-degree box. Aircraft markers have separate source/ICAO
identities and positions. OpenSky is a primary source with adsb.lol fallback,
not a merged feed; a valid empty OpenSky response remains empty.

There were genuine defects: the backend had one snapshot across all regions,
so a new region could receive the old region's observations during cooldown;
its in-flight region change was ignored. Camera timers could also fire during
slow drags and follow. The frontend and backend default coordinates were fixed;
they did not imply global coverage. Latitude/longitude order and feet-to-metres
conversion were already correct.

The new behavior is explicit and bounded:

- The viewport-center ellipsoid intersection chooses a rounded candidate after
  camera movement settles and a 1.5-second debounce. Moving/follow cameras do not
  choose regions. Looking into space disables the action rather than inventing
  a sub-camera position. Pole centers clamp to 88 N/S; longitude wraps at 180.
- Open Layers and use **Refresh Region** to commit the candidate. Navigation alone
  makes no aircraft request. One four-by-four-degree cell is queried even at
  continental/global zoom. No automatic multi-region sweep is performed.
- Four-minute polling stays pinned to the chosen region during follow; manual
  camera motion pauses new loads. A new region clears old markers immediately.
  Refreshing the same region preserves selection. If the target leaves the
  region, becomes unavailable or expires, existing follow stops with an explicit
  message; ATLAS does not chase it through new provider regions.
- Eight bounded, region-keyed snapshots share a serialized provider, cooldown,
  deduplication and real history. An uncached region during cooldown is empty
  with a wait message. Cache reads preserve actual timestamps, not a new refresh
  time. Provider failures retain only that region's stale snapshot.
- The existing compact layer row shows query bounds, count, source, last success,
  radius, quota/backoff and coverage status. No permanent panel was added.
- Recorded trails now accept realistic polling latency below five minutes while
  retaining jump/dateline/outage splitting. Arrival interpolation keeps its
  existing shorter gap limit; no extrapolation or flight routes are invented.

Important files: `backend/app/intelligence/aircraft_regions.py`,
`aircraft_quota.py`, `adsblol.py`, `backend/app/api/intelligence.py`,
`frontend/src/features/intelligence/useAircraft.ts`,
`frontend/src/features/globe/{engine,aircraftRegion,GlobeViewer,aircraftTrail}`,
`frontend/src/features/layers/LayerSummary.tsx` and behavior tests. No dependency
or default-port changes. Cesium initialization stays in the globe feature.

## Real observations and positioning

All these are actual adsb.lol responses, not fixtures. Times are UTC on Nov 17.
Each query used 180 NM, then clipped to the listed box. Counts may change later.

| Region | Query center | Box: south/north, west/east | Raw records | Valid displayed | Distinct positions | Success UTC |
| --- | --- | --- | ---: | ---: | ---: | --- |
| London region | 51 N, 0 E | 49/53, -2/2 | 274 | 150 | 150 | 17:08:54 |
| Delhi region | 29 N, 77 E | 27/31, 75/79 | 20 | 16 | 16 | 17:13:29 |
| Dallas region | 33 N, -97 E | 31/35, -99/-95 | 525 | 326 | 326 | 17:16:33 |

For **every displayed object**, the provider row matched normalized identity and
latitude/longitude; geometric altitude, then barometric altitude, converted feet
with 0.3048. Cesium entity positions converted back to those coordinates with
maximum horizontal numeric error below 2.2e-14 degrees and altitude error below
0.01 m. Existing negative-altitude ground clamping is retained. This verifies
transport/normalization/render consistency, not independent ADS-B ground truth
or precise vertical-datum accuracy. No duplicate entity identities were created.

Switching regions replaced the marker set. A cooldown response for a new region
contained zero old-region markers and no fabricated success timestamp. Old data
remains available only through its explicit region cache/history, subject to
existing retention and stale markers.

[Before: unchanged application at global zoom](screenshots/step21-before.png) |
[London](screenshots/step21-london.png) |
[Delhi](screenshots/step21-delhi.png) |
[Dallas](screenshots/step21-dallas.png) |
[Mobile coverage controls](screenshots/step21-live-controls-mobile.png) |
[Antimeridian](screenshots/step21-antimeridian.png).

The populated before image uses unchanged commit
`55729c83d70d69597d2f17eef95bae0958a45d0f`, built in an isolated ignored directory
with the existing dependencies. Its settled Home-region image shows 106 genuine observations in one European region while the globe spans continents. The initial
sandbox-denied before capture is retained separately as
[unavailable data](screenshots/step21-before-unavailable.png). These are functional
coverage illustrations, not same-time/same-camera visual accuracy comparisons.

## Provider limits and requests

Reviewed the current official [adsb.lol access and quota documentation](https://www.adsb.lol/docs/open-data/api),
[official API schema](https://api.adsb.lol/api/openapi.json) and
[OpenSky REST documentation](https://openskynetwork.github.io/opensky-api/rest.html).
adsb.lol documents 500 unauthenticated requests/day/IP, UTC reset and 429
Retry-After. Its schema bounds point queries at 250 NM; ATLAS uses 180. OpenSky
small boxes of at most 25 square degrees cost one credit per request; a wrapping
box uses two separately budgeted parts. OAuth/license confirmation stays required.
Existing attribution, ODbL notices and restricted real-data exports remain.

ATLAS uses a conservative 480/day **per-user persisted ledger**, a shared
three-minute minimum, and four-minute selected-region polling (about 360/day
before manual changes). SQLite atomic reservations share usage across local
processes and restarts, fail closed on storage errors, and persist 429 backoff.
Retry-After supports seconds and HTTP dates; provider errors back off without
endpoint rotation or immediate retry loops. `%LOCALAPPDATA%/ATLAS/aircraft-usage.sqlite3`
contains only usage metadata, never observations or credentials. Other apps/users
on the same IP remain outside this ledger; provider-side limits are authoritative.

The instrumented new app made **five successful observation GETs**: Home,
London, Delhi, Dallas and one subsequent Dallas update. Their minimum observed
provider timestamp separation was 184.499 seconds. A direct diagnostic London
request and two normally spaced original-app baseline captures bring the total
to **eight successful aircraft-data GETs**. The first baseline capture caught
imagery loading; the accepted retake waited for the globe to settle. The JSON
separates local API POSTs from actual provider GETs.
Local cooldown/cache POSTs and cache-only browser tests did not create provider
GETs. No live 429 was encountered. Mocked tests cover daily exhaustion, UTC reset,
429 seconds/date backoff, malformed data and fail-closed storage. Earlier denied
sandbox connections and a schema-path timeout yielded no usable observations;
the correct official schema path subsequently returned 200. No quotas were reset
or bypassed for QA, and no endpoint was rotated to evade limits.

## Tracking and regression evidence

Real Dallas aircraft `a1427f` remained selected and followed from observation
17:16:32.001 to 17:21:09.005, a 277.004-second interval. Follow movement generated
no region changes; periodic requests stayed at 33 N, -97 E. Its two real history
samples were retained and, after the trail-gap fix, rendered as one two-vertex
recorded polyline. [Follow](screenshots/step21-follow.png) |
[Recorded trail](screenshots/step21-recorded-trail.png).

Chromium development and extracted-production regressions passed: aircraft
selection/follow/exit, satellite search/Inspector/orbit/follow, coordinate search,
bookmarks, four-category analytics, timeline playback and Live/current,
Demo/Offline, weather/earthquake fixtures, and no AIS UI or requests. Actual
production CSV and GeoJSON downloads used explicitly synthetic sources; real
restricted exports stay disabled. Viewports: **1920x1080, 1366x768, 1280x800 and
390x844**, without horizontal overflow. Live coverage controls remained keyboard
focusable after the settle debounce. Real Cesium drag/settle, antimeridian,
60,000-km zoom and looking away from Earth passed cache-only tests with no extra
provider requests. Normal-flow page/console error checks were clear.

HD remains restricted to exploration with tracking layers disabled. Saved DPAPI
configuration restored real imagery/terrain after browser refresh in development
(116 aerial / 104 terrain responses) and the final freshly extracted runtime on
its existing **port 8002** (100 aerial / 104 terrain responses). No token or
credential setting was changed. [Final packaged HD](screenshots/step21-hd-packaged.png).

## Checks, package and limits

- Frontend full suite: **228 tests / 44 files passed**, ESLint, strict typecheck,
  format check and production build passed. After the trail correction, all
  **27 affected tracking tests** passed, with lint/build/format rechecked.
- Backend full suite: **290 passed / 2 opt-in skipped**, Ruff lint and format
  passed. Region/provider tests passed after the nullable OpenSky radius metadata
  clarification. The expanded package guard/native suite passed **22/22**, twice
  across runtime candidates; the final run includes the trail correction.
- Native ZIP tests used a fresh extraction outside the repository, quoted paths,
  all 19 offline wheels, Setup, Start, assets/health, no maritime route, graceful
  Ctrl+Break shutdown and free-port verification. Final HD then used that
  extracted runtime and the existing per-user 8002 setting. QA browsers/servers
  were closed; user applications and system settings were left alone.
- Existing Cesium large-chunk and two upstream backend deprecation warnings remain.
  Initial sandbox DPAPI/temp ownership restrictions were resolved by running in
  the real Windows user context with fresh task-specific temporary paths; no
  product workaround or weakened security was introduced.

The updated artifact is
`dist/ATLAS-v0.2.0-Windows-Local-Preview.zip`, with a `.zip.sha256` sidecar.
Final documentation/evidence serialization preserves all **409 native-tested
runtime/wheel members** byte for byte. CRC, every manifest hash, deterministic
repeat, original-token, user-config and QA-global exclusion checks are performed
on delivery. Raw observation feeds/caches and the usage ledger are never bundled.

Limits: regional volunteer coverage can be sparse, empty, delayed or unavailable;
markers expire after five minutes. Fixed cell/radius, 500-object cap and provider
quotas remain. The chosen region is session-local and follow does not chase an
aircraft outside it. History remains process-local. OpenSky successful live access
was unconfigured; primary/fallback and empty-response behavior are unit tested.
Real weather remains unconfigured without its existing non-commercial confirmation;
Demo behavior was verified. Satellite predictions retain their existing provenance
and freshness limits; no new live satellite coverage claim. No cross-browser,
physical-device, screen-reader, remote-CI or long-duration GPU/performance claim.
The project redistribution-license decision remains with the owner.

Implementation commits: `8cfde8f`, `219ed7d`. Final evidence/package commit and clean
working-tree state are reported in the completion response. Step 21 stops here.

Reproduction: start `scripts/record-step21-providers.py` with the backend venv
Python and Vite with `ATLAS_API_TARGET=http://127.0.0.1:8002`. With the existing
local Playwright runtime installed, run `scripts/verify-step21-live.cjs` and
`verify-step21-ui.cjs`. The recorder writes only public aircraft responses to
ignored `.tools/step21-real`; never commit or package those files. The live harness
honors cooldowns; optional `ATLAS_QA_RESUME=1` reuses its prior completed region
checks. QA instrumentation is injected only into development responses and never
enters application source/bundles. See JSON for exact aggregate results.
