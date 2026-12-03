# ATLAS

### Geospatial intelligence on an interactive 3D globe

Explore aircraft, satellite orbits, natural hazards, and global places in one map-focused workspace. ATLAS combines a Cesium globe with source-linked information, object tracking, and a local library for revisiting observations and investigations.

**React · TypeScript · CesiumJS · FastAPI · Python · SQLite**

**Try it locally:** [Windows setup guide](docs/LOCAL-PREVIEW.md) · Demo mode and bundled imagery work without API credentials.

![ATLAS globe workspace](docs/screenshots/step23-global.png)

## What you can do

| Capability | Experience |
| --- | --- |
| **Explore the globe** | Navigate a responsive 3D Earth with multiple basemaps, optional terrain, and imagery controls that preserve the camera view. |
| **Track aircraft** | Query a selected region, inspect aircraft details, follow an available aircraft, and review trails made from recorded observations. |
| **Explore satellite orbits** | Inspect SGP4 predictions, follow satellites, and visualize orbital paths and ground tracks with element timestamps. |
| **Find global context** | Search places, coordinates, airports, ports, and loaded intelligence. Inspect nearby references, natural hazards, and source-linked camera views. |
| **Review changing conditions** | Explore earthquake events and configured weather data with source attribution and freshness indicators. |
| **Save your research** | Keep aircraft and satellite watchlists, retained history, investigation notes, geographic regions, and recorded references in a local SQLite library. |
| **Investigate over time** | Review retained records on the timeline, inspect observation gaps, and export supported datasets as CSV or GeoJSON. |

The globe stays central. Search, layers, the Inspector, and the saved library open in compact overlays, with layouts adapted for desktop and mobile screens.

<details>
<summary><strong>More views</strong></summary>

### Aircraft tracking

![Aircraft Inspector and follow controls](docs/screenshots/step23-aircraft-follow.png)

### Search and nearby context

![Place search and nearby intelligence](docs/screenshots/step23-delhi-context.png)

</details>

## Data that keeps its context

**Live, Demo, and Offline modes** are distinct. Demo observations are labeled synthetic; an unavailable live provider does not silently turn into demonstration data. Sources, observation times, prediction epochs, and stale states remain visible.

Aircraft coverage is regional. Move to an area, open Layers, and use **Refresh Region** to select its coverage. Queries use bounded caches, refresh intervals, and quota controls. Satellite positions are propagated predictions, and recorded aircraft trails connect retained samples within explicit gap limits.

Watchlists identify saved objects without implying current availability. Investigations retain notes and references; historical records remain separate from current data and follow controls.

## Built with

| Layer | Technology |
| --- | --- |
| Interface | React, strict TypeScript, Vite |
| Globe and visualization | CesiumJS, WebGL, SGP4 orbital propagation |
| API | Python, FastAPI, Pydantic, HTTPX |
| Local persistence | SQLite for permitted tracking history, watchlists, investigations, and usage accounting |
| Windows integration | Setup/start launchers and per-user DPAPI credential protection |
| Verification | Vitest, pytest, Ruff, ESLint, Prettier, and Chromium automation |

```text
frontend/src/
  features/        Globe, tracking, search, layers, timeline, and saved library
  components/      Shared interface components
backend/app/
  api/             Local API routes
  intelligence/    Provider adapters, normalization, caching, and orbital logic
  library/         SQLite storage, retention, and schema migrations
scripts/           Development launchers, packaging, and verification tools
docs/              Setup guides, provider notices, architecture, and review evidence
```

## Run locally

The documented development environment uses **Windows, Node.js 22 LTS (22.17 or newer), and CPython 3.12**.

```powershell
git clone https://github.com/Ankit70842/ATLAS.git
cd ATLAS
npm.cmd --prefix frontend ci
py -3.12 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements-lock.txt
```

Start the API in one terminal:

```powershell
.\scripts\backend-dev.cmd
```

Start the interface in another:

```powershell
.\scripts\frontend-dev.cmd
```

Open **http://127.0.0.1:5173**. The API defaults to **http://127.0.0.1:8001**. To use another backend port, pass `--port` to the backend launcher and set `ATLAS_API_TARGET` in the frontend terminal to the matching address.

Bundled imagery and Demo mode do not require API credentials. Optional data providers, terrain, and high-resolution imagery use their documented configuration. The [Windows setup guide](docs/LOCAL-PREVIEW.md) covers the packaged local preview and troubleshooting.

## Local storage and credentials

Tracking history and saved research live under `%LOCALAPPDATA%/ATLAS/library/tracking.sqlite3`, outside the application folder. Settings exposes retention and history-clearing controls. The library retains only supported provider data and keeps attribution alongside records.

Optional imagery credentials use Windows per-user DPAPI protection. The original saved token is not stored in browser storage or committed to the repository. Tracking and HD exploration follow the existing imagery usage policy.

## Development checks

Frontend checks:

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

## Documentation and attribution

- [Windows setup and troubleshooting](docs/LOCAL-PREVIEW.md)
- [Data modes and provider configuration](docs/LIVE-DATA.md)
- [Provider and imagery notices](docs/NOTICES.md)
- [History retention and provider assessment](docs/STEP22-PROVIDERS.md)
- [Protected imagery configuration](docs/LOCAL-ION-CONFIG.md)
- [Search, global context, and interface verification](docs/STEP23-REVIEW.md)

Provider datasets and imagery retain their own licensing and attribution requirements. Coverage, update frequency, and imagery detail vary by source; ATLAS keeps those distinctions visible rather than presenting every layer as worldwide live telemetry.
