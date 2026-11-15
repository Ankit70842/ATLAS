# v0.1.0 — Windows Local Preview

Prepared and verified on Windows with CPython 3.12.16 and Node 22.19.0. Local-preview
verification passed with the limits below. **Public GitHub release is not ready:**
an owner decision on the absent ATLAS project license is required first.

Includes the five optional intelligence layers, offline synthetic demonstration,
Natural Earth globe, search/Inspector, UTC history, regional summaries and safe
bounded exports. No database, native desktop wrapper, authentication or new provider.

Build from the source checkout on Windows x64 with CPython 3.12 and Node 22.17+:

```powershell
npm.cmd --prefix frontend ci
backend\.venv\Scripts\python.exe scripts/package-preview.py
```

The build requires installed backend dependencies and network access to obtain
missing pinned wheels from PyPI (cached wheels are reused). Packaging builds the
frontend with local `.env` files and `VITE_*` environment values excluded. It uses
an explicit allowlist and deterministic ZIP timestamps/order; identical inputs
produce identical archives. Runtime setup uses only the included wheelhouse.
The ZIP includes a file SHA256 manifest and has a separate ZIP checksum.

No repository metadata, environments, node_modules, restricted provider data,
test outputs or local configuration are distributed. Generated bundles remain
ignored under `dist/`. This is not a production service or fully standalone app.

Verified: production FastAPI/static serving; offline wheel setup in an extracted
path containing spaces; launcher startup/reuse/errors; offline globe and five-layer
synthetic history; search/Inspector; playback; regional summaries; CSV/GeoJSON;
settings persistence/corruption recovery; online-imagery failure fallback; refresh;
1440×900, 1366×768 and 390×844 browser layouts; keyboard focus; no critical console
errors. Browser tests use installed Chrome, local production assets and blocked
external HTTPS. Automated flows use `--no-browser` and a controlled browser. One
additional default-browser launch produced actual frontend/worker/offline-image
requests. Native UI inspection timed out awaiting app access, so visible default-
browser confirmation and closing that tab are not claimed. All owned servers were
subsequently stopped; the default-browser tab may remain open.

Frontend: lint/typecheck/format, **174 tests**, production build passed. Backend:
full Ruff checks and **219 tests passed, one Windows symlink-privilege skip**.
Existing two test-client deprecations remain.
Both dependency audits returned zero known advisories; see STEP15-REVIEW.md.

Performance on this host after the timestamp correction: controls ready **415 ms**,
first offline image resource observed **537 ms**. Three-second browser animation
frame scheduling intervals: camera median **7.0 ms**, p95 **13.8 ms**; playback
median **6.9 ms**, p95 **7.2 ms**. These are not GPU render timings or guaranteed
FPS. Script/task/layout CPU time over the focused multi-step scenario was
**1.519 / 2.070 / 0.023 seconds**. Earlier four-cycle forced-GC heap test retained
about **0.64 MiB**; this is not proof of leak freedom. No speed improvement claim.

Final JS: shell **347.95 kB / 105.54 kB gzip**, lazy Cesium **4252.99 kB /
1143.00 kB gzip**. Cesium dominates the remaining visible Vite chunk warning;
supported worker/static paths and existing lazy boundary are preserved.

Known limits: system Python prerequisite; no native app packaging or Python
redistribution; coarse offline imagery; optional integrations are not all live
verified; ion authenticated success unverified; restricted real exports disabled;
history/caches are incomplete and non-durable; no global/live coverage guarantee,
cross-browser, physical-device, screen-reader, remote CI or GPU benchmark claim.
Step 14's bounded live OSM evidence is separate from this release's offline tests.

Fixed during release verification: fractional playback timestamps could reject
otherwise valid satellite responses after ISO serialization. Whole-millisecond
clock precision plus a regression now keeps supported predictions available after
playback; five actual prediction responses returned HTTP 200 in the focused pass.

## Windows setup path repair

The reported `backend\requirements-preview\.txt` treats `requirements-preview`
as a directory; the correct bundled file is `backend\requirements-preview.txt`.
Inspection found the original repository ZIP already contained the correct file
and command, and its native outside-repository setup succeeded. The origin of the
extra separator in the failing copy could not be reproduced or established.

Both launchers now derive explicit quoted absolute paths from `%~dp0`. Setup
preflights the exact requirements file and wheelhouse, and runs isolated pip with
`--no-index` and version checks disabled. Packaging validates startup dependencies
and writes batch files with CRLF line endings. Dependency pins are unchanged.

Native Windows CPython 3.12.16 regression: rebuilt ZIP extracted outside the repo
into a fresh temp path containing spaces; actual Setup and Start scripts invoked
from an unrelated directory with decoy requirements/wheelhouse. All 18 packages
installed solely from bundled wheels; `pip check`, health, frontend JavaScript and
offline-image requests passed. Ctrl+Break produced completed shutdown logs and
released the port. A subsequent actual Chrome smoke against that extraction
rendered one globe canvas/offline imagery with zero page/console errors, then its
launcher shut down cleanly. No default-browser/UI automation was needed for this
repair; browser runs used `--no-browser` plus controlled Chrome.

To rerun the native regression from the source checkout after packaging:

```powershell
$env:ATLAS_TEST_RELEASE_ZIP = (Resolve-Path dist/ATLAS-v0.1.0-Windows-Local-Preview.zip).Path
backend\.venv\Scripts\python.exe -m pytest backend/tests/test_release_package.py -v -s
```

This opt-in test creates a fresh venv outside the checkout, never downloads
dependencies, and verifies archive contents/manifests and arbitrary-working-
directory startup/shutdown. Without the environment variable (or on non-Windows)
the native integration test explicitly skips; pure packaging regressions still run.
