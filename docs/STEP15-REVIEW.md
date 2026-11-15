# Step 15 release review

Scope: Windows loopback local preview, reviewed 2026-11-15. No public deployment,
new provider research campaign, credentials or live datasets were required.

## Security and dependencies

No critical/high local-preview blocker was identified in the scoped review.
This is not a penetration-test certification or a guarantee of security.

- Production serving is limited to the resolved frontend build, uses Starlette's
  traversal-safe static mounts, rejects dotfiles/missing file assets, and preserves
  API 404s. SPA fallback applies to extensionless UI paths. Regression tests cover
  aliases, traversal, absent workers/assets, Host and Origin boundaries. The direct
  symlink escape test is skipped where Windows privileges forbid creating links.
- The launcher reserves a loopback socket exclusively on Windows and passes it to
  foreground Uvicorn. No reload, shell-built server command, public host binding,
  CORS wildcard, TLS/public-host claim or background server process is introduced.
  Cross-origin requests are rejected; responses include nosniff, frame denial and
  a referrer policy. Hashed JS/CSS use immutable caching; other files revalidate.
- Existing bounded Pydantic API inputs, fixed HTTPS provider endpoints, explicit
  refresh/cooldown/quota guards, bounded responses, sanitized provider errors and
  secret fields excluded from representations were retained. OpenCage uses a fixed
  endpoint and server-side key; remote place lookup is disabled in default demo.
- Existing CSV quoting/formula protection, GeoJSON coordinate/time validation,
  licensing allowlist, mixed-set rejection and 1000-record/2 MiB limits remain.
  Existing deterministic regressions verify timeout/quota failures without live
  requests or synthetic substitution. React renders provider text as text; scoped
  searches found no dangerous HTML/eval/pickle/shell-execution constructs in app code.
- Release builds exclude local `.env` files and browser-public environment tokens;
  packaging uses allowlisted sources, includes dependency notices and checksums,
  and excludes environments/caches/repository metadata. No real provider data or
  online tiles are distributed. Pattern scans report locations only, never secrets.
- `npm audit`: 439 dependencies reported, **zero known vulnerabilities**.
  `pip-audit 2.10.1 --no-deps --disable-pip -r requirements-lock.txt`: all 24 pinned
  runtime/dev entries checked, **zero known vulnerabilities**. `pip check` passed.
  Audit tooling is isolated in ignored `.tools`; no project dependency upgraded.
  Advisory results are time-specific and do not establish absence of vulnerabilities.

## Findings retained with limits

| Severity | Finding / disposition |
| --- | --- |
| Public-release blocker | No ATLAS project license grant exists. Obtain owner's decision before public redistribution; do not invent a license. Third-party notices are preserved. |
| Medium outside target | APIs have no user authentication. Loopback/Host/Origin controls reduce accidental exposure but do not protect against hostile local software. Public/multi-user hosting is unsupported. |
| Low | API docs remain available on loopback; no secrets are intentionally included. No broad CSP was added without verifying Cesium workers/optional imagery compatibility. |
| Low | CI actions use version tags rather than immutable SHAs; workflow permissions are read-only, credentials are not persisted, and no `pull_request_target` or untrusted expression shell execution is used. No remote branch-protection/CI verification claimed. |
| Low | No Dependabot/CODEOWNERS policy is configured. No remote governance change is authorized or needed for this local release. |
| Info | ESLint 9 compatibility hold, two upstream Starlette/AnyIO test warnings and Cesium's large-chunk warning remain visible. No risky major-version upgrades or warning suppression. |
| Info | ZIP hashes provide integrity comparison, not signing or origin authentication. Python itself must be installed by the user. |

Agent/application boundary: ATLAS has no runtime LLM, agent execution or prompt
pipeline. Repository instructions prohibit secrets/pushes and use scoped sandbox
permissions. Unrelated agent conversation logs and credential stores were not
scanned or copied. External provider content was treated as data. No remote
protection, global agent configuration or system setting was changed.

## Bundle-size decision

Vite reports 1733 transformed modules. The 347.91 kB shell and 4252.99 kB Cesium
engine (before final preview wording) are separate dynamic chunks; engine gzip is
1143.00 kB. Cesium is the dominant contributor. The shell imports its viewer engine
on demand, while the engine's supported named Cesium APIs still require shared
rendering, geometry, worker and shader machinery. Static assets are copied from
the exact installed Cesium 1.147.0 package. Splitting tightly coupled internals
without a measured benefit risks initialization/worker/offline regressions. No
speculative chunk surgery, preload or chunk-warning threshold increase was made.

## Performance method and limits

Real installed Chrome driven by Playwright against the extracted production ZIP,
launched through `Start ATLAS.cmd` on loopback 8002. Fresh browser context, all
external HTTPS blocked, deterministic historical fixtures, five enabled layers.
Navigation-to-renderer-controls-ready was measured separately from image delivery.
Three-second requestAnimationFrame samples cover camera drag/zoom and playback.
These are **browser animation-frame scheduling intervals**, not measured Cesium
draw counts, GPU execution timings or hardware FPS guarantees. CDP measures JS heap
after explicit GC before/after four complete five-layer off/on cycles. A small
retained delta does not prove leak freedom; no GPU memory benchmark is claimed.

Before the timestamp fix: controls ready 372 ms; camera intervals median 7.0 ms,
p95 7.5 ms, max 90.2 ms; playback median 6.9 ms, p95 7.1 ms, max 13.9 ms.
Forced-GC JS heap 25,897,504 → 26,563,708 bytes (+666,204 bytes, four cycles).
World-region apply/read interaction 49 ms; 4 aircraft, 1 satellite, 6 vessels,
1 weather sample, 1 quake available. These small-fixture results do not predict
global/high-density performance or certify RTX/physical-mobile behavior.

Profiling exposed a correctness issue: fractional `performance.now()` deltas made
the selected clock disagree with ISO timestamps at satellite response validation.
The clock now retains whole milliseconds; a regression tests fractional playback
at all supported speeds and scrubbing. This is a correctness fix, not a claimed
speed optimization. Final focused browser evidence is recorded in PROGRESS.md.

After the fix: controls ready 415 ms; first offline image resource observed 537 ms.
Home-globe drag/zoom intervals median 7.0 ms, p95 13.8 ms, max 90.3 ms; playback
median 6.9 ms, p95 7.2 ms, max 13.9 ms. Script/task/layout CPU duration deltas were
1.519/2.070/0.023 seconds over the focused interaction scenario (not per frame).
Satellite availability persisted after playback with five HTTP 200 calculation
responses. Different camera/scenario timing means these are verification samples,
not an apples-to-apples performance optimization comparison.
