# ATLAS

Professional global intelligence and geospatial monitoring platform — **Step 1: project foundation**.

This step contains a React/TypeScript/Vite status page and an independently runnable Python/FastAPI service. No tracking, mapping, live feeds, AI, authentication or database is implemented. The frontend status describes the frontend only; it does not claim backend connectivity.

## Windows 11 setup

Prerequisites: Git, Node.js 22.12+ (22 LTS recommended), npm, and standard Windows CPython 3.12+. Run commands in PowerShell from the repository root. Use `npm.cmd` to avoid PowerShell execution-policy restrictions; no virtual-environment activation is needed.

```powershell
npm.cmd --prefix frontend ci
python -m venv backend/.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
```

`python` must resolve to Windows CPython, not MSYS/MinGW Python. If using the Windows Python launcher, replace `python` with `py -3.12` in the venv command. This project's verification environment required a project-local CPython because its PATH points to MSYS; see PROGRESS.md.

No environment variables are required. The root `.env.example` documents the reserved configuration location; `.env` files are ignored. Environment loading and future provider settings will be added only when needed. Never place secrets in browser-exposed `VITE_*` variables.

## Run locally

Open two terminals at the repository root:

```powershell
# Terminal 1
.\scripts\frontend-dev.cmd
```

```powershell
# Terminal 2
.\scripts\backend-dev.cmd
```

Frontend: http://127.0.0.1:5173

Backend health: http://127.0.0.1:8000/health → `{"status":"ok"}`

API documentation: http://127.0.0.1:8000/docs

Stop either service with Ctrl+C. Both bind to loopback. Frontend port conflicts fail explicitly; backend reports port conflicts. The two services do not require each other in Step 1; CORS is intentionally unnecessary.

Port 8000 was occupied on the verification machine. If it is occupied locally, run the direct backend command with `--port 8001` and open http://127.0.0.1:8001/health. Stop development servers before running `npm ci` on Windows to avoid locked executable files.

Equivalent direct commands:

```powershell
cd frontend
npm.cmd run dev
```

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## Tests and production build

From the repository root:

```powershell
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
cd backend
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m pip check
```

Frontend tests render the actual React component and verify the foundation status and scope disclaimer. Backend tests exercise HTTP response status, JSON contract, content type and unknown-route behavior using FastAPI's TestClient. Neither suite requires a running server or external service.

The frontend build includes TypeScript checking and outputs `frontend/dist`. Run `npm.cmd --prefix frontend run preview` to serve it on http://127.0.0.1:4173. This is a local preview, not a production deployment setup.

## Structure and conventions

`frontend/src` contains the entry point, foundation screen, styles and colocated tests. `backend/app/api` owns HTTP routes; `backend/app/main.py` assembles the API. `backend/tests` owns backend contract tests. `scripts` contains Windows development entry points. Add modules when features require them; empty future feature directories are deliberately omitted.

`frontend/package-lock.json` locks frontend dependencies; use `npm ci` for repeatable installs. Backend direct requirements and the verified transitive environment are pinned separately. Install `backend/requirements-lock.txt` to reproduce the tested Python environment, or `backend/requirements-dev.txt` to resolve the declared direct dependencies.

Project history is local on `main`; no remote or GitHub push is configured. See [PROGRESS.md](PROGRESS.md) for verification results and milestone scope.
