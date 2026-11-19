# ATLAS v0.2.0 — Step 23 completion report

Completed 2026-11-19. Stopped after Step 23. No push, tag or publication.

## 1. Repository and release audit

The initial tree had **13 modified tracked files and 24 untracked files** from
the earlier tracking-library feature, archive/timeline integration, tests and
review tooling. [Exact paths/hashes](STEP23-AUDIT.json) and the
[ownership/release assessment](STEP23-AUDIT.md) were recorded before implementation.
Local `.tools/step22-*.py` scripts and verification artifacts are consistent with
an earlier automated implementation. The initiating person cannot be established
from Git's configured author identity alone; no human ownership is invented.

The old ZIP passed CRC and its frontend matched current `frontend/dist` exactly,
confirming that uncommitted library behavior was included. Its Step 22 review still
said verification was pending; that historical inconsistency was disclosed and
preserved. Initial focused library/timeline checks passed 12 frontend and seven
backend tests. The library uses local APIs; the scoped scan found no credential
patterns or unsafe HTML/evaluation calls in those changes. Ignored local credential
helpers are not release inputs. This was a scoped audit, not a universal secret scan.

No unrelated work was discarded or automatically committed. **34 original files
remain byte-identical**; only App, Inspector and packaging integrate Step 23 edits
with their prior changes. Their pre-existing library portions remain uncommitted.
The ZIP intentionally reflects this working tree, rather than pretending to be a
clean-HEAD build. `RELEASE-SOURCE-STATE.json` records Git HEAD, actual source-input
hashes and all 37 preserved baseline paths. Credentials, user databases, quotas,
caches, raw feed archives, QA fixtures and test-only viewer globals are excluded.

## 2. Implemented experience

- One compact search, the existing floating Inspector and a nearby-information
  section now connect geographic navigation, infrastructure and loaded intelligence.
- The floating layer manager groups Live intelligence, Infrastructure, World events
  and Observation. Optional toggles persist in `atlas.explore.v1` alongside the
  existing original-layer preferences. No large permanent navigation panel was added.
- The source index contains 5,282 airports, 1,081 ports, 11 located camera views
  and 243 Natural Earth place names. It is loaded locally once; camera motion and
  context opening do not fetch external providers.
- Minimal Cesium controls, existing four layers, modes, follow/trails, satellite
  predictions, timeline, analytics/exports, bookmarks, imagery/terrain restrictions,
  aircraft region/quota policy, DPAPI and Windows launchers remain. Vessels stay disabled.

## 3. Unified search

Search names, city/country context, ICAO/IATA, callsigns/ICAO24, satellite names/NORAD,
earthquakes, available hazards and official camera viewers. Results are grouped,
source-labeled and deduplicated by identity, with a 60-result local cap. Typing
does not call a provider. Arrow keys, Home/End, Enter and Tab work; coordinates
validate locally. Clicking a supported result selects it, flies there and opens
the existing Inspector. Unlocated camera results link to the official viewer and
never invent a position. Additional place lookup is explicit, optional and retains
OpenCage/OpenStreetMap attribution and the existing testing-only provider scope.
Search in historical mode uses the available shared-time intelligence records;
static infrastructure and current hazard metadata are labeled independently.

## 4. Clustering and decluttering

Airports, ports and camera views cluster separately on geographic grids of 20°,
5°, 1°, 0.2° and 0.025°, according to altitude. View bounds reduce regional work.
Global inputs reduce from **6,374 records to 194 markers**.
Cluster clicks zoom into the region; count labels describe aggregates, not individual
source positions. Individual selected coordinates are never moved to a centroid.
Selected/hovered records receive restrained labels/highlights. Selection is retained
through visibility filters; clear it explicitly when finished.

Tracking wins overlapping picks. Infrastructure inspection preserves an active
follow camera; explicit regional overview stops follow and frames the region at
450 km. Click-away clears reference selection while preserving an active follow.
Reduced-motion preferences apply to cluster navigation. Existing Cesium entities
are reused, owned entities alone are removed, and decluttering follows the existing
200 ms telemetry throttle rather than scanning on every render frame.

## 5. Camera sources and coverage

Eleven **GeoNet / Earth Sciences New Zealand** volcano views have published active
WGS84 mount coordinates. Same-mount views remain distinct views. All new individual
viewer URLs returned HTTP 200; that does not verify image uptime/freshness. The
original 22 NPS viewers remain unlocated. Two validated directory links cover
Northern Ireland traffic and Japanese volcano monitoring; directories are not
counted as cameras. Traffic Scotland returned 403 during validation and was deferred.
No restricted FTP service, login bypass, embedding, image polling or recording was
used. [Sources and terms](STEP23-SOURCES.md), including
[GeoNet's data policy](https://www.geonet.org.nz/policy), document attribution and scope.

## 6. Contextual intelligence and hazards

Nearby context uses **200 km surface great-circle distance**, up to 20 reference
records and 12 already-loaded intelligence records. Distances are not three-dimensional
aircraft/satellite ranges. Missing observations are explicitly unavailable, never
zero activity. A nearby selection retains its regional context; a distant reference
updates it. An explicit aircraft-region refresh uses the existing cooldown/quota
logic; merely opening context never requests new aircraft data.

Static infrastructure, observed/historical records, earthquake occurrence times,
model weather, predicted satellites and approximate hazards retain their distinct
source/time labels. Hazards have meaningful categories/colors, category and pinned-
region filters, geometry UTC, fetch time, stale state and NASA links. Cached hazard
records remain inspectable after a failed refresh. Existing 15-minute shared
backoff, HTTP 429 Retry-After, 2 MB/200-event bounds, latest-Point-only behavior,
memory-only Offline retention and no fabricated Demo hazards are preserved.

## 7. Performance measurements

| Measurement | Actual result |
| --- | --- |
| Local search-index construction | 12.04 ms |
| Pure search, 100 queries | median 0.61 ms; p95 1.42 ms; max 21.07 ms |
| Global cluster generation, 100 iterations | median 1.28 ms; p95 1.95 ms |
| Production UI search, five queries | median 12.0 ms; p95 18.3 ms |
| Cesium post-render intervals during camera motion, 89 samples | median 7.3 ms; p95 13.8 ms; max 19.6 ms |
| Browser JavaScript heap sample | 90.8 MB used |
| Port layer off/on pair | 85.9 ms |
| Camera selection to visible Inspector plus two animation frames, one ready-app sample | 350.0 ms |

Stress inputs included the full infrastructure/camera catalog, the existing verified
**350-aircraft synthetic fixture**, one satellite prediction, 40 earthquake entities
and 26 actual NASA hazard points. Synthetic responses retained `demo=true` and
explicit source labels; they were not presented as real aircraft observations.
The final mixed pass contained 350 aircraft, one satellite, 40 earthquake entities,
26 hazards and 220 global reference markers. Measurements are local headless Chromium
and Node results, not physical-device, GPU-memory, sustained-load or worldwide
coverage guarantees. Browser frame samples were taken during the moving mixed
tracking pass; all-layer counts were verified after adding NASA metadata.

## 8. Actual screenshots

- [Global decluttering](screenshots/step23-global.png)
- [Unified Delhi search](screenshots/step23-search-delhi.png)
- [Delhi airport and Inspector](screenshots/step23-delhi-airport.png)
- [Aircraft follow](screenshots/step23-aircraft-follow.png)
- [Corrected official camera details](screenshots/step23-camera-inspector.png)
- [Approximate hazard details](screenshots/step23-hazard-inspector.png)
- [Authorized HD exploration](screenshots/step23-authorized-hd.png)
- [Mobile layers, 390 px](screenshots/step23-layers-390.png)
- [Offline](screenshots/step23-offline.png)

1920×1080, 1366×768, 1280×800 and 390×844 layouts passed without horizontal
overflow or page errors. Actual cluster picking, keyboard search, selection,
preferences after reload, follow preservation and regional return were exercised.
The final camera correction also passed a targeted console-error check. Screenshots
are native captures; Demo captures are not live-provider coverage claims.

## 9. Tests and preservation

- Frontend lint, TypeScript, formatting and production build passed.
- Full frontend: **242 passed / 48 files**. Final affected regressions: **29 passed**
  after the context/reduced-motion corrections.
- Backend Ruff lint/format passed. Full backend: **326 passed, two opt-in skips**.
- Final metadata correction: **15 affected API/catalog tests passed**.
- Native Windows release/source-state suite: **33 passed** against the corrected ZIP.
- Targeted final camera: correct encoding/nearby region, no page or console errors.

Regression coverage includes source coordinates, dateline/pole bounds, clustering,
entity ownership/reuse, search identities, preferences, nearby distances, cache and
mode separation, source links, hazard attribution and failed-refresh retention,
follow-camera behavior and existing original-layer/timeline/export/library tests.
No dependency upgrades or new packages were introduced. The existing Cesium large-
chunk warning and two backend deprecation warnings remain visible and documented.

## 10. Windows release

`C:\Users\Ankit\Documents\Smth\atlas\dist\ATLAS-v0.2.0-Windows-Local-Preview.zip`

Fresh extraction with spaces, offline **Setup ATLAS.cmd** from all 19 bundled
wheels, `pip check`, **Start ATLAS.cmd**, backend/frontend assets/APIs, manifests,
CRC, source state, graceful Ctrl+Break and released port passed. Production Chromium
also ran through the extracted launcher on **127.0.0.1:8002**. Authorized HD loaded
**131 aerial / 44 terrain responses**; the protected revision
survived reload and backend restarts. QA used an isolated copy of existing DPAPI
bytes; the original credential file remained unchanged.

Final documentation serialization verifies that all **420 native-tested runtime,
wheel and launcher members** remain byte-identical. Source state and documentation
are updated transparently; no private user configuration enters the ZIP. Use a
short extraction path to avoid Windows' legacy path-length limit.

## 11. Known limitations

- Place names are a small 243-entry reference catalog; optional configured lookup,
  coordinates and saved locations extend navigation. It is not a global address index.
- Port country context exists for 642/1,081 records from a conservative Natural Earth
  point-in-country join. Other assignments remain unknown; this is not jurisdiction.
- Only 11 camera views have coordinates; NPS viewers/directories do not gain guessed
  markers. Link validity is not stream availability. No global camera-coverage claim.
- Hazard positions/times are approximate metadata, not warnings, perimeters or
  forecasts. Latest polygons are omitted; the cache/backoff resets on backend restart.
- Aircraft remains regional, quota-limited and coverage-dependent. The Delhi workflow
  correctly showed no loaded nearby aircraft; follow testing used available Demo
  observations elsewhere. No invented Delhi traffic or expanded provider polling.
- Existing four-layer analytics, CSV/GeoJSON export and saved tracking-library scope
  remain unchanged. Reference overlays do not become historical tracking records.
- Original uncommitted Step 22 work remains uncommitted, explicitly included in the
  working-tree release. The repository is intentionally not clean; it is reconciled.
- No remote CI, physical mobile hardware, long-duration stability or new live-aircraft
  provider coverage claim. Original project/provider redistribution constraints remain.

## 12. Local commits and final state

```
b20271e Audit Step 22 working-tree ownership and Windows release inputs before Step 23
2597dec Add sourced offline exploration index and validated GeoNet camera metadata
0cd5403 Unify exploration search, contextual Inspector and zoom-aware infrastructure clustering
ea3595d Polish contextual selections and reconcile release source inputs without committing library work
6567635 Complete contextual region transitions and production exploration regression harness
9c59033 Correct camera metadata encoding and guard sourced viewer descriptions
```

The final evidence/documentation commit is identified in the completion response.
Remaining dirty paths are exactly the original 37 audited library-related paths.
All owned QA servers/browsers are closed and port 8002 was released. No push, tag,
publication, vessel reactivation or implementation beyond Step 23.
