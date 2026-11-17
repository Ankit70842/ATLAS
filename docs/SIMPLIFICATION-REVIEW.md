# Post-Step-20 application simplification

The active application now has four layers: **aircraft, satellites, earthquakes
and weather**. Ships/Vessels have no controls, catalog/navigation entries, counts,
Inspector, empty state, search placeholder, analytics rows, demo/history records
or Cesium renderer allocation in the shipped app. Removing the empty planned-layer
container lets the manager end directly after its advanced controls, without a
reserved row or blank card. Existing spacing tokens and responsive dialogs remain.

The frontend no longer mounts or imports the AIS provider or vessel renderer from
its application entry. Old `atlas.layer.maritime.v1` preferences are ignored and
cannot allocate markers, send requests or prevent HD exploration. The Bing imagery
policy now checks only aircraft and satellite layers; turning both off restores
the saved HD preference. The original DPAPI store, private broker, Settings token
replacement/removal and per-user packaged port 8002 are unchanged.

The backend no longer mounts maritime routes or includes AIS in either Live or
Demo provider pools. Neither AIS environment values nor timeline reads initialize
AIS providers. Demo and retained-history API output excludes vessel records. Common
local-access checks were extracted from the dormant maritime router, preserving
loopback and same-site protection for weather, earthquakes and timeline.

[Retained integration code and historical contracts](ARCHIVED-AIS.md) document
AISStream, AISHub, validation, bounded history and the optional resolver. Their
provider and legacy UI tests remain; the API tests explicitly mount an isolated
FastAPI instance. A fresh-interpreter regression proves active startup, Live/Demo
pools and demo history do not import those modules, even with AIS environment
settings present. There is no new enable flag and Step 21 has not started.

## Verification

- Frontend lint, strict TypeScript, format check, **224 tests / 42 files** and
  production build passed. The two files flagged by the first format check were
  formatted and the format check then passed; no test failure was hidden.
- Backend Ruff lint/format passed; **286 tests passed, two opt-in tests skipped**.
  Isolated AIS normalization, service and legacy router tests are still included.
- Real Chromium at **1920x1080, 1366x768, 1280x800 and 390x844** showed exactly four
  layer rows, no horizontal overflow, no vacant planned-layer container and all
  four advanced controls. No page errors or AIS requests occurred despite the
  saved vessel preference being true.
- Browser interactions passed for aircraft search/Inspector/above and behind
  follow/exit, satellite search/orbit/follow, coordinate search, bookmark save,
  four-category regional analytics, shared historical timeline/playback, return
  to current, Offline and Demo. These checks used the application's explicitly
  synthetic Demo provider through its real backend, not a claim of new live-feed
  coverage. Remaining provider integrations retain their existing unit contracts.

Screenshots: [desktop layers](screenshots/simplification-layers-1366.png),
[mobile layers](screenshots/simplification-layers-390.png),
[satellite tracking](screenshots/simplification-satellite.png).

- Development HD loaded **93 real aerial tiles** using the saved DPAPI credential
  with the old vessel preference true. A browser refresh restored HD without entry;
  zero maritime requests and page errors were recorded. See the
  [HD screenshot](screenshots/simplification-hd-dev.png).
- Native Windows ZIP checks passed **19/19** from a fresh extraction with spaces:
  offline Setup with existing pinned wheels, Start, built assets, unchanged health,
  no maritime route in OpenAPI, HTTP 404 for the retired route, graceful shutdown
  and a released port. The generic local-access module is a required package file.
- The packaged runtime loaded **280 real aerial tile responses** and **27 terrain
  responses**, then restored HD after refresh and a process restart on the existing
  per-user port **8002**. It also passed Offline cancellation and all four viewport
  sizes with zero page errors. [Packaged HD](screenshots/simplification-hd-packaged.png)
  remains separate from tracking imagery, with no repeated credential entry.
- Remaining warnings are the existing large lazy Cesium chunk and two backend
  deprecations. No dependencies or Windows settings were changed. Live provider
  coverage, performance improvements and remote CI are not newly claimed.

Raw [verification evidence](SIMPLIFICATION-MEASUREMENTS.json) distinguishes Demo
browser interactions, real protected HD tile responses, unit tests and native ZIP
checks. The Windows ZIP retains its existing filename under `dist/`, with a SHA256
sidecar. Final documentation serialization preserves the native-tested runtime.
Original-token and QA-debug exclusions, archive CRC and manifest hashes are checked.
No push or publication, and no Step 21 implementation.

## Recommended next milestone

**Persistent tracking history and saved investigations.** Aircraft history currently
lives only in the backend process and disappears on restart. A bounded local history
store plus saved aircraft/satellite watchlists would make the existing timeline,
search, Inspector and regional exports more useful without another feed or toolbar.
Preserve source timestamps, freshness, provider attribution, license restrictions
and retention limits; never turn an absent observation into a reconstructed route.
This is a recommendation only; no implementation is included in this follow-up.
