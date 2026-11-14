# ATLAS development instructions

These rules apply to the entire repository. Follow the current user request and
its milestone scope; explicit task-specific verification requirements take priority.

## Workflow and usage efficiency

- Work on one explicitly requested milestone at a time. Never automatically start
  the next milestone or implement features reserved for it.
- Check Git status/branch and read relevant README.md and PROGRESS.md sections at
  task start. Preserve user changes. Inspect only files/configuration relevant to
  the task; use targeted searches instead of unnecessary repository-wide scans.
- Reuse existing components, utilities, conventions and architecture. Prefer simple,
  maintainable solutions and focused edits over broad rewrites or abstractions.
  Do not rewrite working functionality or refactor unrelated code without a reason.
- Avoid rereading unchanged files, reinstalling valid dependencies, or repeating
  successful checks without a relevant change or unresolved concern.
- Justify new dependencies. When dependency inputs change, use the existing lockfile
  and verify compatibility; do not blindly upgrade unrelated packages.
- Run affected tests during implementation. Run the complete required verification
  suite once before finishing; rerun failed checks after relevant fixes, together
  with affected regression checks. Do not repeatedly retest unchanged behavior.
- Avoid unnecessary browser sessions, screenshots and repeated viewport testing.
  Never sacrifice correctness, security or necessary verification to save usage.
- If a blocker requires extensive unrelated work, stop the dependent work, report
  the blocker and needed scope decision, and complete unaffected authorized work.

## Frontend

- Preserve React, strict TypeScript, Vite and existing module boundaries. Reuse
  design tokens and UI primitives; preserve responsive layouts and accessibility.
- Handle loading, empty and error states explicitly. Mark unavailable functionality
  honestly; do not disguise demonstration data as real tracking or live information.
- Clean up listeners, timers, requests, subscriptions and external resources.
  Avoid unnecessary React rerenders, especially for high-frequency telemetry.
- Keep Cesium-specific initialization, camera and resource logic in
  `frontend/src/features/globe`, isolated from unrelated UI and future object models.
- Preserve version-matched Cesium asset preparation through the existing npm scripts.
  Do not commit generated `frontend/public/cesium` assets or build output.

## Backend and local environment

- Preserve FastAPI architecture, existing API behavior and `/health` compatibility
  with the frontend development proxy. Validate inputs/configuration and handle
  errors explicitly. Never hardcode secrets.
- Keep development defaults: frontend `127.0.0.1:5173`, backend `127.0.0.1:8001`.
  Use the existing port override when needed (8002 has been used locally), update
  `ATLAS_API_TARGET` accordingly, and do not terminate unrelated processes.
  Do not change defaults without justification or add unnecessary CORS exposure.
- Use Node 22 LTS, at least 22.17, and standard Windows CPython 3.12 with the existing
  project venv. Do not depend on incompatible MSYS Python or change system settings.
- On PowerShell use `npm.cmd`; use the venv Python directly without activation.
  The launchers are `scripts/frontend-dev.cmd` and `scripts/backend-dev.cmd`.

## Testing and verification

- Add meaningful behavior-based tests for new functionality. Preserve existing
  tests, mock external APIs at appropriate boundaries, and avoid brittle snapshots
  or tests that merely mirror implementation details. Unit tests must not require
  credentials or live external services.
- Before completing an application milestone, run the frontend checks below.
  Run backend Ruff lint/format checks and pytest when backend code or shared
  integration behavior changes, or when the milestone explicitly requires them.
- For documentation/workflow-only tasks, verify edited instructions against actual
  configuration and review the diff/whitespace; application suites and browser
  tests are unnecessary unless explicitly required by the task.
- Never claim checks passed unless they actually ran. Distinguish mocked/unit,
  real-browser, production-preview and remote-CI evidence. Clearly report unverified
  behavior, warnings and limitations; do not suppress warnings just for clean output.

Frontend checks, from the repository root:

```powershell
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run format:check
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```

Backend checks, from `backend`:

```powershell
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m pytest
```

## Browser verification

- Use real browser testing when visual or interactive changes require it. Test
  representative desktop, laptop and mobile sizes plus affected breakpoints;
  follow any explicit milestone viewport requirements.
- Check critical interactions, keyboard/focus behavior, layout overflow and console
  errors. Capture screenshots only when useful for review or regression evidence.
- Reuse the QA session where practical. Retest affected behavior after fixes rather
  than repeating unchanged flows. Close owned QA sessions and servers when finished;
  do not disturb unrelated applications. Report tooling/coverage limits honestly.

## Security, data and dependencies

- Use maintained, compatible dependencies. Document justified compatibility holds
  and known advisories; avoid forced peer-version upgrades or unnecessary packages.
- Review external data licensing, provider usage terms and required attribution.
  Avoid unauthorized scraping and handle unavailable external services gracefully.
- Keep API credentials in environment variables. Never expose private tokens in
  frontend bundles: `VITE_*` values are browser-public. Optional ion tokens must be
  public, read-only and appropriately restricted; credentials remain untracked.

## Performance

- Prioritize reliable performance over unnecessary visual effects or premature
  optimization. Use evidence to justify performance changes.
- Avoid excessive polling, redundant network requests and expensive work on every
  camera/pointer event. Throttle telemetry where appropriate.
- Manage WebGL/GPU resources carefully. Clean up Cesium viewers and subscriptions,
  prevent duplicate instances, and preserve camera state during surrounding UI changes.

## Git, documentation and completion

- Preserve all existing Git history. Create meaningful incremental commits only at
  genuine, verified implementation boundaries; never manufacture commits, squash
  completed development history, rewrite previous commits or force-push.
- Never commit secrets, local environments, dependency folders, build output,
  caches or unnecessary generated files. Intentional review artifacts may be kept
  when useful and free of sensitive data.
- Do not push to GitHub unless explicitly requested. Keep the working tree clean
  at milestone completion when possible; report any remaining changes accurately.
- Keep README.md accurate and update PROGRESS.md after each completed milestone.
  Record important architectural decisions, actual verification and known limits.
  Avoid rewriting unrelated documentation.
- Keep final reports concise: implemented features/work, important files changed,
  tests and verification, limitations, commit hashes, working-tree status and
  readiness for the next milestone. Readiness is not authorization to start it.
