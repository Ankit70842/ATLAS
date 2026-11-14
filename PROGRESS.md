# ATLAS progress

## Step 1 — complete (2026-11-15)

- Independent local `atlas` repository on `main`.
- React + TypeScript + Vite frontend with a minimal, responsive foundation screen.
- Python + FastAPI backend with modular `/health` route and typed JSON response.
- Independently runnable tests, frontend lockfile, pinned backend requirements and verified environment snapshot.
- Windows development commands, setup documentation, environment example and Git ignore/line-ending rules.
- No future monitoring features implemented; Step 2 awaits user approval. No Git remote or push.

## Verification results

| Check | Result |
| --- | --- |
| Frontend clean `npm.cmd ci` | PASS; 87 packages installed, audit reported 0 vulnerabilities |
| Frontend Vitest | PASS; 2 tests |
| TypeScript + Vite production build | PASS; output in `frontend/dist` |
| Frontend dev server | PASS; Vite ready on 127.0.0.1:5173 |
| Frontend HTTP smoke checks | PASS; HTML and transformed App.tsx both HTTP 200, application status present |
| Backend dependency installation | PASS; Windows CPython 3.12.16 virtual environment |
| Backend pytest | PASS; 2 tests, 1 upstream deprecation warning |
| Backend `pip check` | PASS; no broken requirements |
| Backend Uvicorn startup | PASS on 127.0.0.1:8001 |
| Live `GET /health` | PASS; HTTP 200, `{"status":"ok"}` |

Frontend component tests use server rendering; no browser interaction or visual browser QA was performed. The backend health check confirms application process health only.

## Known issues and environment notes

- Port 8000 was already occupied by an unrelated local process. Left it untouched and verified ATLAS on 8001; README documents the override.
- This machine's default Python is MSYS/MinGW, which could not install Pydantic's native dependency. Downloaded uv and standard Windows CPython into ignored `.tools/`, then recreated `backend/.venv` using `.tools/python/cpython-3.12.16-windows-x86_64-none/python.exe -m venv --clear backend/.venv`. Normal Windows installations can follow README directly. `.tools` is a local bootstrap artifact, not an application dependency.
- Starlette's TestClient emits one AnyIO `BlockingPortal` deprecation warning. Tests pass; no application error or suppression added.
- Sandbox restrictions required elevated tool execution for network installs, Vite's config loader and Git metadata writes. No system execution policy was changed.
- An initial frontend audit finding was resolved by updating Vite/Vitest. A clean install and final audit passed. One clean-install attempt encountered Windows file locking while Vite was running; stopping the ATLAS dev server resolved it.

## Next milestone

Step 2 is complete following the verification below. Step 3 (dashboard UI) awaits
explicit approval and has not been started.

## Step 2 inspection (2026-11-15)

Inspected all 25 tracked files, lockfile metadata, installed dependencies, launchers,
tests, Git history and runtime versions before editing. Clean starting tree at
`a6a7ddf`; Node 22.19.0, npm 10.9.3 and virtual-environment Windows CPython 3.12.16.
TypeScript is already strict. No ESLint, Prettier, Ruff or CI exists. Tests use
server rendering and TestClient. Backend import/router structure is appropriate.
Launchers lack prerequisite diagnostics and still default to port 8000; README
agrees with that outdated default. Root environment example contains no settings.
Starlette 0.49.3 references `anyio.abc.BlockingPortal` at import, causing the
documented upstream warning with AnyIO 4.16.0. Preserve the architecture and UI.

## Step 2 completed (2026-11-15)

- Preserved strict TypeScript, the existing page design and the modular FastAPI API.
- Added flat ESLint configuration for TypeScript, React, Hooks and Refresh;
  conflict-free Prettier, lint/typecheck/format scripts and LF source line endings
  with CRLF Windows launchers. Formatted only files covered by frontend checks.
- Added a real React DOM mount test and validated development proxy configuration.
- Added Ruff lint/import/format rules and development requirements. Backend API
  tests still pass; added environment/default/CLI port validation tests.
- Default backend port is now 8001, with shell and CLI overrides, loopback-only
  startup and useful prerequisite errors. Launchers do not reinstall dependencies.
- Added a root-env-configurable Vite development proxy for relative `/api` requests.
  No application feature, browser API integration or broad CORS policy was added.
- Updated environment documentation, ignore rules, setup/run/troubleshooting steps.
- Added independent frontend/backend GitHub Actions jobs with locked installs,
  maintained Actions, dependency caching, read-only permissions and job limits.

### Dependency decisions

Audited rather than blindly upgrading. Existing Starlette and pytest pins had
advisories. Updated FastAPI 0.121.0 to compatible 0.135.4, pinned patched Starlette
1.3.1 and pytest 9.0.3, and added Ruff 0.14.5. Other backend pins remain unchanged.
Frontend runtime/build versions were retained. Scoped a minimatch 11 override to
the TypeScript lint parser to address GHSA-g3hv-75wg-m249; lint and `npm ls` pass.
Installed jsdom 27.4.0, compatible with this machine's Node 22.19.0.

### Final verification

Commands below were actually executed; frontend commands run in `frontend`, backend
commands in `backend` unless explicitly stated. Windows Python is the existing
`.venv/Scripts/python.exe`, not MSYS Python.

| Command/check | Actual result |
| --- | --- |
| `npm.cmd ci --cache .npm-cache` | PASS; clean lockfile install, audit: 0 vulnerabilities |
| `npm.cmd ls --depth=0` | PASS; no invalid/missing direct dependencies |
| `npm.cmd run lint` | PASS; zero warnings |
| `npm.cmd run typecheck` | PASS |
| `npm.cmd run format:check` | PASS |
| `npm.cmd test` | PASS; 12 tests across 3 files |
| `npm.cmd run build` | PASS; TypeScript and Vite production build |
| `python -m pip install -r requirements-lock.txt -r requirements-dev.txt` | PASS; lock and declared requirements agree |
| `python -m pip check` | PASS; no broken requirements |
| `python -m ruff check .` | PASS |
| `python -m ruff format --check .` | PASS; all 7 Python files formatted |
| `python -m pytest` | PASS; 12 tests, 2 upstream warnings |
| Root invocation: `backend/.venv/Scripts/python.exe -m pytest backend` | PASS; 12 tests |
| `python -c "from app.main import app; print(app.title)"` | PASS; ATLAS API |
| `uv tool run --from pip-audit pip-audit -r requirements-lock.txt --no-deps --disable-pip` | PASS; no known vulnerabilities in complete pinned snapshot |
| `actionlint .github/workflows/ci.yml` (1.7.12) | PASS; no diagnostics |
| Frontend launcher from outside project root | PASS; port 5173, HTML and transformed React module served |
| Backend launcher default startup | Port 8001 occupied; conflict visible, no unrelated process terminated |
| Backend shell override to 8002 | PASS; live `/health` HTTP 200 with `{"status":"ok"}` |
| Vite `/api/health` with target 8002 | PASS; real backend response HTTP 200 |
| Real copied project path containing spaces, launchers invoked from its parent | PASS; frontend 5174, backend 8003, HTML/React module/proxy/health HTTP 200 |
| CLI `--port 8003` overriding invalid shell variable | PASS; backend starts |
| Missing frontend dependencies / missing Windows venv | PASS; actionable messages, exit 1 |
| Invalid backend port | PASS; clear parser error, exit 2 |
| Git diff and ignore checks | PASS; no whitespace errors; env/dependencies/builds/caches ignored |
| Versioned-candidate generated-folder and common secret-signature scan | PASS; zero matches; no actual credentials added |

The initial Ruff format check identified `app/dev.py`; formatting it resolved the
failure and both Ruff checks were rerun successfully. All ATLAS smoke-test servers
started in this step were stopped after verification. Existing listeners on 8000
and 8001 were left untouched. No third-party service calls occur during tests.

### Known warnings, limitations and follow-up

- ESLint 9.39.5 is deprecated upstream. The current `eslint-plugin-react` peer range
  supports only through ESLint 9, so the compatible pair is retained without force
  or legacy peer installation. It does not fail checks; migrate both together when
  React lint support for ESLint 10 is available.
- Starlette 1.3.1 still references the deprecated AnyIO `BlockingPortal` alias and
  also warns about its HTTPX-to-HTTPX2 TestClient transition. These are upstream
  test-only warnings and do not block startup, tests or development. No warning
  filters or dependency source patches were added. Resolve with a tested compatible
  Starlette/client update; avoid replacing the test client solely to hide warnings.
- A preliminary synthetic directory-junction alias caused Vite's dependency
  optimizer to fail. Ordinary launch paths and a real directory containing spaces
  passed. Launch through the actual checkout path; junction alias support is not
  included in this milestone.
- Port 8001 startup could not be verified successfully because it is occupied.
  Default parsing is tested; the same launcher passed using safe overrides.
- actionlint validated workflow syntax locally. Ubuntu/GitHub-hosted execution
  remains unverified because the repository has not been published or pushed.
- jsdom validates DOM mounting; no real-browser visual or end-to-end test is
  claimed. The existing page design remains unchanged.
- Audits report no known vulnerabilities, not a guarantee of absence of defects.
  The simple signature scan is not a comprehensive secret-detection service.

### Local history

- `6c19d1d`: frontend quality checks, DOM/configuration tests and development proxy.
- `206e9e3`: backend quality/dependency fixes and Windows startup configuration.
- Final CI/documentation commit records this verified milestone; see `git log`.

No GitHub push. No new critical issues identified. Next planned milestone is
**Step 3: dashboard UI**, pending explicit approval.
