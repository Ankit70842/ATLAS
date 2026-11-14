# ATLAS

ATLAS is a global intelligence and geospatial monitoring platform in development.
Steps 1–3 establish the engineering foundation and a responsive intelligence
dashboard. Mapping, live feeds, geographic search, AI, databases and authentication
are future work. The only connected service is the existing FastAPI health endpoint.

## Current interface

- Dark dashboard with a full-height visualization viewport, top toolbar and status bar.
- Collapsible navigation with active sections and clearly disabled future layers.
  Global View, Activity, Timeline and Bookmarks show honest informational empty states.
- Docked inspector on desktop; modal inspector drawer on tablet/mobile. Metadata,
  source attribution and timestamps remain unavailable until real objects exist.
- Layer management with five planned categories, disabled visibility/filter controls
  and source explanations. No counts, fake positions or generated events.
- Search foundation with input, clear action, `Ctrl+K` / `⌘K`, focus handling and an
  explicit Step 5 notice. It does not submit requests or fabricate results.
- Functional sidebar mode, density and reduced-motion settings, with local
  persistence, stored-value validation, session fallback and a reset action.
- Backend checking/connected/disconnected states with a five-second timeout and
  manual retry. Status reflects the last health check, not continuous availability.
  The frontend remains usable without the backend. Data feeds always show disconnected.

Desktop uses expanded navigation from 1440px; laptops use a compact rail by default.
Below 1024px navigation and the inspector use keyboard-accessible dialogs. Mobile
uses a simplified toolbar. Explicit sidebar preferences override automatic sizing
on desktop/laptop. Native dialogs provide background inertness and Escape handling;
focus wrapping/restoration and scrollable keyboard regions are implemented explicitly.

[Desktop screenshot](docs/screenshots/step-3-desktop.png) ·
[Mobile screenshot](docs/screenshots/step-3-mobile.png)

## Stack and prerequisites

- Windows 11, Git, Node.js **22 LTS, 22.12+**, and npm.
- Standard Windows **CPython 3.12** (the verified Python version). Do not use
  MSYS/MinGW Python for this project. CI uses Node 22 and Python 3.12 on Ubuntu.
- React 19, TypeScript 5.9 (strict), Vite 7 and Vitest.
- FastAPI, Uvicorn, pytest, Ruff; ESLint and Prettier for the frontend.

Use PowerShell commands below from the repository root unless stated otherwise.
`npm.cmd` avoids PowerShell's `npm.ps1` execution-policy issue. No administrator
access, virtual-environment activation or execution-policy changes are needed.

## Install

```powershell
npm.cmd --prefix frontend ci
py -3.12 -m venv backend/.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements-lock.txt -r backend/requirements-dev.txt
```

If the Python launcher is unavailable, use `python -m venv backend/.venv` only
after confirming `python` is standard Windows CPython 3.12. Reuse an existing
Windows `.venv`; do not recreate it on each launch. The repository does not require
machine-specific interpreter paths. The ignored `.tools` directory on the original
development machine contains its Step 1 local Python bootstrap.

`package-lock.json` locks frontend dependencies. Backend `requirements.txt`
declares runtime pins; `requirements-dev.txt` adds development pins;
`requirements-lock.txt` pins the complete tested development environment. Install
both lock and dev files as shown so inconsistent pins fail rather than drift.
After intentional backend dependency changes, regenerate the lock with
`python -m pip freeze` using the project's development venv and rerun checks.

## Windows startup

Open two terminals:

```powershell
# Terminal 1
.\scripts\frontend-dev.cmd
```

```powershell
# Terminal 2
.\scripts\backend-dev.cmd
```

The launchers change to the correct directories, reuse installed dependencies,
report missing prerequisites and preserve exit codes. Absolute launcher paths also
work from another directory, including when the project path contains spaces.
Stop servers with Ctrl+C before reinstalling dependencies on Windows.

| Service | Default address |
| --- | --- |
| Frontend | http://127.0.0.1:5173 |
| Backend health | http://127.0.0.1:8001/health |
| API documentation | http://127.0.0.1:8001/docs |
| Development proxy health | http://127.0.0.1:5173/api/health |

`GET /health` returns HTTP 200 and `{"status":"ok"}`. It checks application process
health only. Frontend availability, backend health and feed availability are separate.
Both development servers bind to loopback. There is no permissive CORS middleware.

Manual equivalents (each in a separate terminal):

```powershell
cd frontend
npm.cmd run dev
```

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.dev
# Or use Uvicorn directly; this bypasses app.dev's environment/port parser:
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8001
```

## Environment configuration

No settings or credentials are required. Defaults work without `.env`.

| Setting | Default | How it is read |
| --- | --- | --- |
| `ATLAS_BACKEND_PORT` | `8001` | Shell environment, by `app.dev` |
| `ATLAS_API_TARGET` | `http://127.0.0.1:8001` | Root `.env` or shell environment, by Vite |

The backend intentionally does **not** load `.env`. Port precedence is CLI `--port`,
then shell variable, then default. Invalid values fail clearly; valid ports are
integers from 1 to 65535. Use `--no-reload` for a single-process development run.

```powershell
$env:ATLAS_BACKEND_PORT = '8101'
.\scripts\backend-dev.cmd
# CLI can override the variable:
.\scripts\backend-dev.cmd --port 8201 --no-reload
```

For a changed backend port, set the matching proxy target in the frontend terminal:

```powershell
$env:ATLAS_API_TARGET = 'http://127.0.0.1:8101'
.\scripts\frontend-dev.cmd
```

Alternatively copy `.env.example` to root `.env` and edit `ATLAS_API_TARGET` there.
Restart Vite after configuration changes. Shell variables take precedence over
the env file. The target must be an HTTP(S) origin without credentials, a path,
query or fragment. The Vite development proxy forwards `/api/health` to `/health`;
the health client uses `/api/health`. It is not a production proxy:
production routing will be configured when deployment is in scope. No production
URLs are hardcoded. Production hosting must route `/api` to the backend; without
that routing the dashboard reports disconnected and remains usable.

`.env` files are ignored. Never commit real credentials or put secrets in `VITE_*`
variables, which are public browser values. To clear a shell override use
`Remove-Item Env:ATLAS_BACKEND_PORT` or `Remove-Item Env:ATLAS_API_TARGET`.

## Quality checks, tests and build

Frontend, from the repository root:

```powershell
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run format:check
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
# Apply formatting when needed:
npm.cmd --prefix frontend run format
```

Backend, from `backend`:

```powershell
cd backend
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m pip check
# Apply formatting / organize imports when needed:
.\.venv\Scripts\python.exe -m ruff format .
.\.venv\Scripts\python.exe -m ruff check --select I --fix .
```

Backend tests also run from the root using
`.\backend\.venv\Scripts\python.exe -m pytest backend`. Frontend tests exercise
the React page through server rendering and jsdom, including navigation, dialogs,
settings, storage failures, health failures/timeouts/cancellation and configuration.
The original rendering/contract tests remain, with page assertions updated for the
dashboard's content. Backend tests cover HTTP contracts and port parsing.
Tests require no running servers, secrets, external APIs or network access.

The production build typechecks and writes `frontend/dist`. Run
`npm.cmd --prefix frontend run preview` for a local preview at port 4173.
Preview is not a production deployment or development API proxy.

The Step 3 suite has 40 frontend tests and 12 backend tests. Unit tests mock network
requests and provide jsdom's missing browser primitives; they do not establish real
browser focus or layout correctness. Chromium/Playwright visual and keyboard checks
were performed separately at 1920, 1440, 1366, 1024, 768 and 390px. Axe found no
violations in the 12 final views checked. This is not a claim of complete accessibility
compliance or cross-browser coverage. See PROGRESS.md for exact scope and results.

ESLint checks TypeScript, React, Hooks and Refresh. Prettier owns formatting;
`eslint-config-prettier` disables conflicting lint rules. Ruff checks errors,
imports and basic Python quality. No warning filters hide upstream warnings.

## CI

`.github/workflows/ci.yml` runs on future pushes and pull requests. Independent
Ubuntu jobs install locked dependencies and execute the checks above. Actions use
read-only repository permissions, disabled persisted Git credentials, dependency
caches and ten-minute job limits. No API credentials or paid services are needed.
The workflow was checked locally with actionlint; it has **not run on GitHub**.
No remote has been configured and nothing has been pushed.

## Troubleshooting and current limitations

- **Port in use:** do not kill unrelated processes. Port 8000 is intentionally
  avoided. If 8001 is occupied, choose a free port through `--port` or the shell
  variable and update the proxy target. Verification used 8002 because 8001 was
  occupied too. Frontend port conflicts fail explicitly; an override is available
  through `frontend-dev.cmd --port 5174`.
- **Missing Python/dependencies:** follow the install commands. MSYS Python is
  incompatible with Pydantic's Windows wheels; use standard CPython.
- **Locked esbuild executable:** stop Vite before `npm ci` on Windows.
- Use the actual checkout path when launching Vite. A synthetic directory-junction
  alias triggered an upstream optimizer error; a real path containing spaces passed.
- **ESLint install warning:** ESLint 9 is currently deprecated upstream, but
  `eslint-plugin-react` declares support only through version 9. Keep the compatible
  pair until the plugin supports ESLint 10, then upgrade together and rerun checks.
- **Backend test warnings:** Starlette's TestClient references AnyIO's deprecated
  `BlockingPortal` alias and warns about its future HTTPX-to-HTTPX2 migration.
  Both are upstream, non-blocking test warnings. No suppression or installed-library
  patch is used; revisit with a compatible Starlette/test-client dependency update.
- The TypeScript lint parser has a scoped `minimatch` 11 override to address
  GHSA-g3hv-75wg-m249. Lint and dependency checks pass. Remove the override once
  typescript-eslint itself depends on the patched major.

## Structure and development status

`frontend/src/App.tsx` orchestrates the shell. `src/components` owns the small SVG icon,
button, state-message and dialog primitives. `src/features` separates navigation,
viewport, inspector, search, layers and settings. `src/hooks` owns preferences,
responsive queries and health lifecycles; `src/lib` contains health contract and
preference validation logic. `src/app` owns the status bar and dashboard behavior tests.
Design tokens and responsive styling live in `src/styles.css`. `src/test` supplies
jsdom setup. `frontend/config` retains development proxy validation and tests.
`backend/app/api` owns routes; `main.py` assembles the app and `dev.py` runs local
development. `backend/tests` contains API and configuration tests. `scripts` owns
the Windows launchers; `.github/workflows` owns CI.

The viewport is isolated from navigation and inspector state and can be replaced
with CesiumJS in Step 4. No mapping, charting, global-state or UI-library dependency
was added. The wireframe sphere is a static illustration, not an interactive globe.
Inspector/search loading and error variants are reusable components covered by tests;
they are not exposed as invented provider activity. Only the dark theme is supported.
No real-browser performance benchmark, screen-reader audit or Firefox/WebKit test
has been performed. Browser QA tools are isolated under ignored `.tools` and are not
application dependencies or CI jobs. Existing CI runs all repository unit checks;
it has still not run remotely.

No empty future-feature modules or deployment infrastructure are introduced.
See [PROGRESS.md](PROGRESS.md) for actual verification results and remaining notes.
Next planned milestone: **Step 4, CesiumJS globe**, pending explicit approval.
