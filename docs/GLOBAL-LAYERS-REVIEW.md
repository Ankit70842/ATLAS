# Global Intelligence Layers — completed 2026-11-19

Added sourced airport/port overlays, explicit pinned catalog-area loading,
in-panel filtering and locate, Cesium marker picking/source cards, official NPS
viewer discovery and opt-in bounded NASA EONET metadata. All new controls are
collapsed/off by default. See [usage and provider scope](GLOBAL-LAYERS.md).

## Verification

- Full frontend: lint, strict TypeScript, format, 236 tests / 47 files and production
  build passed. Final layout correction additionally passed all 39 affected new,
  Dashboard and GlobeViewer tests, plus lint/typecheck/format. Release build passed.
- Full backend: 318 passed, two opt-in tests skipped; Ruff lint/format passed after
  the new router import ordering was corrected. Four new release guard parameters
  were subsequently covered by the separate native release suite.
- Focused new behavior: 14 backend tests cover real catalog identities/coordinates,
  dateline bounding/truncation, malformed inputs, local access, source timestamps,
  latest polygon omission, duplicate events, bounded download, genuine empty data,
  concurrency, cache/offline/Demo separation, failures and 429 seconds/date backoff.
  Four frontend tests cover positions, ownership/cleanup, pick identities, source
  URL restrictions, pinned areas, modes, cancellation and error states.
- Refresh tooling exactly reproduced all bundled records and original source
  hashes from the reviewed downloads; timestamp alone changes.
- Real Chromium development and fresh extracted production both passed 1920×1080,
  1366×768, 1280×800 and 390×844. No page errors or horizontal overflow. Verified
  keyboard focus, mobile Escape, unchanged four original switches, no vessels,
  airport locate, actual marker click, sourced details, explicit area load, NASA
  Live → Offline retention and 22 official camera viewer links without embedded
  media. Two real NASA fetches were made, one per backend process; later reads
  used its shared cache. Detailed aggregates and screenshots accompany this file.
- Native Windows ZIP: **30/30 passed**, including fresh extraction with spaces,
  offline installation from all 19 bundled wheels, pip check, Start from another
  working directory, health/assets, new catalogs/camera APIs, cache-only hazard
  default, absence of maritime routes, graceful Ctrl+Break and released port.
  Extracted production Chromium separately used **127.0.0.1:8002**, with successful
  graceful shutdown/port release. No existing user settings or credentials changed.

Unit tests use mocks at external-provider boundaries; real-browser checks use
bundled source catalogs and live NASA metadata. These do not establish worldwide
feed completeness, source accuracy, camera uptime, throughput or HD performance.
DPAPI, aircraft-region/quota, tracking and permitted imagery policy regressions
are in the existing full suite; no new authenticated imagery test is claimed.

## Limits and preservation

Airports exclude smaller facilities. Ports are historical cartographic locations,
not ship tracking, operations or congestion. The 400-entry per-catalog area cap,
40-result list and 200-event NASA cap are explicit. Camera metadata has no sourced
coordinates: official links only, no guessed markers or redistribution of media.
Hazards use latest Point geometry; polygons are omitted. Metadata is approximate,
not an emergency warning. NASA cache/backoff is memory-only and resets on restart.
Reference overlays are independent of the tracking timeline, search/analytics,
exports and saved tracking library. No new dependencies or API keys.

Minimal Cesium UI, four existing layers, Step 21 region tracking, persistent aircraft
quota, DPAPI credential persistence, tracking/HD imagery restrictions, offline
imagery and Windows defaults/configured port remain intact. Existing Cesium bundle
size and two backend deprecation warnings remain. An initial native extraction in
the deeply nested chat folder exceeded Windows MAX_PATH; using a shorter path
passed without system changes. Prefer a short extraction location.

The repository began with uncommitted tracking-library work and Step 22 evidence.
Those changes were preserved and excluded from this expansion's commits. The ZIP
reflects the current working tree including that existing work. The final ZIP is
reserialized with final documentation only; all 420 native-tested runtime/wheel/
launcher members are checked byte-for-byte unchanged. Manifest and CRC are checked.
No credentials, user databases, quota ledger, caches or QA globals enter the ZIP.

Implementation commits: `178605f` (API/catalogs), `cffc595` (controls/globe).
Final documentation/packaging commit follows these. No push, tag or publication.
