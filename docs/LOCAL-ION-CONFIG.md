# Persistent Cesium ion configuration (Windows)

ATLAS saves the original ion token with **Windows DPAPI CurrentUser** protection
at `%LOCALAPPDATA%\ATLAS\credentials\cesium-ion.dpapi`. It is outside the checkout,
extraction directory and release ZIP. Development and packaged ATLAS share this
per-user setting, so refreshing the browser, restarting ATLAS or extracting a new
ZIP does not require token entry again. No new dependency or system setting is
required. Existing basemap and Live/Demo/Offline preferences remain independent.

DPAPI uses the Windows user's logon protection, without the machine-wide flag.
See Microsoft's [CryptProtectData](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata)
and [CryptUnprotectData](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptunprotectdata)
documentation. Writes use encrypted temporary files and atomic replacement;
corrupt/unreadable configuration fails explicitly without a plaintext fallback.
No token is saved to localStorage, sessionStorage, environment files or bundles.

## Development import and packaged startup

- The normal `scripts/backend-dev.cmd` / `python -m app.dev` development launcher
  enables a **one-time import** of `.tools/step19-ion-token.txt` when no saved
  configuration exists. After encrypting and verifying a read-back, ATLAS removes
  that exact plaintext file. It never deletes a concurrently changed source.
  Failed migration keeps the source file and reports an error without its contents.
- The existing token has been migrated successfully. The `.tools` plaintext file
  is intentionally gone; the encrypted per-user setting is now authoritative.
- Packaged `Start ATLAS.cmd` reads the same protected setting. It never searches
  the ZIP or extraction directory for a development token file. No Node or rebuild
  is needed to configure credentials in the packaged app.
- A **non-secret**, optional `%LOCALAPPDATA%\ATLAS\preview.json` can select a
  per-user preview port: `{"port":8002}`. CLI `--port` overrides it. Without this
  file the packaged default remains `127.0.0.1:8001`; development remains frontend
  5173/backend 8001. Invalid local settings produce a clear error.
- This user's unchanged token accepts development origin
  `http://127.0.0.1:5173/` and preview origin `http://127.0.0.1:8002/`, but the
  metadata request for origin 8001 returned 403. The user's `preview.json` therefore
  selects **8002**, keeping the existing restrictions instead of broadening them.
  Run ordinary **Start ATLAS.cmd**; an explicit `--port 8002` also works.

The application does not edit Cesium account permissions or allowed URLs. Keep
only `assets:read` and required assets (2 for Bing Aerial, optionally 1 for World
Terrain), with the specific local app origins allowed. Account eligibility,
quotas, source coverage and licensing still apply. See [ion access tokens](https://cesium.com/learn/ion/cesium-ion-access-tokens/)
and the [Step 19 imagery review](STEP19-REVIEW.md). Do not use an administrative
token or broaden the allowed URLs to a wildcard just to suppress an access error.

## Settings: replace or remove

Open **Settings > Configure high-resolution imagery**. Enter a public read-only
token and select **Apply and load aerial**. The input clears; after the protected
save succeeds, ATLAS selects ion and reloads its provider without recreating the
viewer or moving its camera. A failed save retains the previous setting and shows
an error. **Forget token** removes the saved credential and the active session's
provider access. An encrypted removal marker prevents the development file from
silently re-importing it after refresh/restart. A new explicit Settings save can
restore access. Reset preferences does not delete the protected credential.

Removal is local configuration removal, not revocation in the Cesium account.
Previously issued provider credentials in another open tab may remain valid until
that tab reloads or the service expires them. Revoke a compromised token in Cesium.
The protected file is tied to the Windows user's DPAPI context; copying it to a
different user/machine is not a supported credential migration. Re-enter through
Settings if Windows protection becomes unavailable. There is no token-export API.

## No original-token read API

The original token remains on the backend. The frontend loads only configured
state and a non-secret revision. Settings sends replacement input to the loopback
backend; the value is never returned. For imagery/terrain, a fixed-asset metadata
broker calls Cesium over HTTPS with the original token in an Authorization header,
then returns only **provider-issued** Bing/asset credentials and attribution.
Tiles still load directly from their authorized providers; there is no tile proxy,
authentication bypass, offline tile cache or token baked into the frontend.

The broker forwards the validated browser origin, so existing ion URL restrictions
continue to apply. Original-token echoes, upstream error bodies and unexpected
provider endpoints fail closed. Requests are limited to assets 1/2, bounded bodies,
timeouts and concurrent work, with no automatic metadata retries for rate limits.
Terrain's scoped credential refresh is bounded to one retry for a 401 only.

Local configuration/metadata operations are excluded from OpenAPI, require a
loopback Host, exact same Origin, same-origin Fetch Metadata and a custom request
header, and return `Cache-Control: no-store`. No cross-origin access or CORS grant
was added. There is no GET endpoint that returns the original saved token.
These are a personal loopback-app boundary, not authentication against malicious
software already running locally as the user or administrator. Provider-issued
credentials necessarily exist in browser memory for direct Cesium tile requests.
Never publish raw HAR/console exports containing provider keys.

## Verification

`backend/tests/test_local_ion.py` covers migration/read-back/source removal,
restarts, persistent removal, corruption, failed atomic replacement, concurrent
import, real Windows DPAPI round-trip/tamper rejection, request boundaries, no
original token in status/metadata/errors, no-store middleware and per-user ports.
Frontend tests cover reload/restoration, asynchronous Settings, non-secret
revision changes, provider attribution, scoped terrain credentials and renewal.
External service unit responses use fixtures; no account is required by tests.

`scripts/verify-ion-persistence.cjs` verifies actual HD imagery after refresh and
owned process restarts, replacement/removal/restoration, real terrain and four
viewport sizes. `ATLAS_QA_PHASE=packaged` and `ATLAS_QA_APP_ROOT` select a fresh
extracted preview; the packaged check uses its user-specific default port (8002
for this user). It verifies successful real tiles separately from unit mocks.
The development import test consumes the initial plaintext file. The original
Step 19 direct-token screenshot harnesses describe the earlier session-only
workflow; use the persistence harness for this configuration architecture.

Current verification results, screenshots, archive integrity and commit hashes
are recorded in PROGRESS.md and the completion report. Existing Cesium large-chunk
and upstream backend deprecation warnings remain. Nothing is pushed or published.


## Tracking imagery policy (Step 20)

The original credential, CurrentUser DPAPI store, automatic development migration,
replace/remove controls and packaged origin on port **8002** are unchanged.
Whenever aircraft, satellite or maritime layers are enabled, ATLAS substitutes EOX
for a saved ion/Bing preference, including Demo. Disable all three mobile layers
for HD exploration; no token re-entry is needed. Offline retains local imagery.
This respects Cesium's [content usage guide](https://cesium.com/learn/ion/content-usage-and-attribution-guide/)
and [Bing terms](https://cesium.com/legal/terms-for-bing/), which restrict asset
tracking. The saved preference stays intact; Map sources & legends shows the
active basemap. Global uniform building-level detail is not guaranteed.
