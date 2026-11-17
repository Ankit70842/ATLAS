# Live data (Step 16)

The toolbar **Data** selector chooses **Live**, **Demo**, or **Offline**. This is
independent of **Live/current** on the UTC timeline, which selects the time being
displayed. Mode and individual layer switches persist in this browser/origin.
Invalid stored values use defaults; unavailable storage makes changes session-only.

Live is the first-launch preference. Aircraft, satellites, earthquakes and weather
are the four active layers, enabled initially. Enable any layer in the
single Layers manager to load it automatically. Advanced filters and object lists
remain under one disclosure. Refresh is optional and cannot bypass upstream guards.
One provider never blocks another or the globe's startup.

Demo uses separate synthetic providers and caches. A failed Live provider never
falls back to fixtures. Offline reads retained local snapshots, cached orbital
elements and cached weather, without contacting external providers; local HTTP
requests still serve the application and calculate satellite positions. Offline
forces Natural Earth imagery and disables remote place-name search. Coordinate
search, saved locations and local intelligence search remain usable. If the browser
reports a disconnection while Live is preferred, effective mode becomes Offline;
reconnection resumes Live. Browser online detection is a hint, not proof of Internet
availability: individual failures remain visible. Select Demo explicitly for a
fully synthetic offline demonstration.

Only orbital elements/cooldown are persisted on disk. Other actual observations
and weather caches are process-local; Offline after a fresh restart may be empty.
Offline never substitutes Demo. Historical gaps remain missing.

## Providers, permissions and coverage

| Layer | Provider/access | Bounds and refresh policy |
| --- | --- | --- |
| Aircraft | adsb.lol, limited keyless API; OpenSky is primary when explicitly authorized and configured | Explicit Refresh Region commits the settled viewport-center focus to a four-degree latitude/longitude cell, clipped at poles and wrapped at the dateline. adsb.lol point query radius 180 nautical miles; results clipped to the cell, capped at 500. Three-minute minimum across regions/tabs; persisted per-user 480/day UTC budget below the documented 500/day/IP allowance. Failures back off up to one hour; Retry-After can extend to one day. |
| Satellites | CelesTrak keyless STATIONS group | Up to 50 stations by default (existing maximum 100), not a complete satellite catalog. One persisted two-hour download guard. Local SGP4 position calculation every ten seconds while active. Non-200 responses halt downloads for operator review, preserving the existing restriction. |
| Earthquakes | USGS keyless public catalog | Past 24 hours initially; advanced 1/7/30-day windows, depth/magnitude/search filters and clustering retained. Latest 1000 events, so long windows can truncate. Five-minute automatic refresh; one upstream request/minute shared across windows. |
| Weather | Open-Meteo keyless **non-commercial use only**, explicit server confirmation retained | Settled camera focus or selected location. Camera cells rounded to degrees; backend cache keys to 0.1 degree for manual queries. 1.2-second camera debounce and 1.2-second weather debounce; ten-minute/32-cell cache. Existing 60-second global request guard and conservative 180-cost/day budget remain. Regional overlay can request nine discrete samples, not global coverage. |

Home is 47 N, 8 E at 12,500 km altitude. Aircraft initially query this region.
Navigation debounces for 1.5 seconds after camera motion settles, then presents a
candidate without fetching. **Refresh Region** applies it; a camera center looking
into space cannot choose a region. At global zoom this is still one local cell,
never a scan of all visible countries. Polling stays on the selected region every
four minutes (at most about 360/day without manual changes), and pauses during
manual camera motion. Follow movement does not choose regions. The three-minute
minimum is global across local ATLAS processes using this Windows account.
Eight process-local regional snapshots retain separate bounds/timestamps with a
three-minute freshness TTL; a new region never receives another region's objects.
An uncached region during cooldown is empty with an explicit wait message.

The adsb.lol usage ledger is `%LOCALAPPDATA%/ATLAS/aircraft-usage.sqlite3`, containing
only UTC day, request count and next allowed time, not observations or secrets.
SQLite reservations serialize processes, fail closed on errors and survive
restarts. 429 Retry-After (seconds or HTTP date) persists; provider-side IP quota
is authoritative and other users/apps can consume it. Local requests cap at 480,
leaving 20 below the documented 500/day/IP allowance, not reserving those 20.
The provider point radius is 180 NM, below its schema maximum of 250 NM, then
results are clipped to the selected 16-square-degree box. OpenSky requests that
box directly (one credit per non-wrapping part); it is a primary/fallback choice,
not a merged feed. Separate source identities/history remain intact.

The home camera faces central Europe. Aircraft coverage is
regional even when the whole Earth is visible. Motion is not extrapolated into
invented paths. Heading-aware markers, observation timestamps/age and source names
remain available in the Inspector. No military filter is offered because this
adapter does not establish reliable classification.

Satellite positions and ground tracks are **calculated predictions**, not direct
observations. Element epoch, age, category (currently Stations), SGP4 time and
source remain inspectable. Weather is **model-current estimates**, not station
observations or a separate forecast product. USGS timestamps describe earthquake
occurrence and revision, not application retrieval.

Selecting or entering an explicit weather location pins those coordinates. Camera
updates do not replace that choice. **Follow camera focus** in advanced Weather
controls resumes automatic camera sampling.

Status meanings: LIVE means a successful real-source snapshot, including zero
results; it does not certify uninterrupted coverage or each object's freshness.
LOADING, STALE, ERROR, DEMO, OFFLINE, KEY REQUIRED, REFRESH REGION, WAIT and RATE LIMITED are distinct. Observation and
element timestamps provide finer freshness information. Stale snapshots are retained
after provider failures within existing observation retention limits. Unconfigured
weather explicitly requests configuration rather than claiming a live connection.

## Configure weather securely

These are **backend shell environment variables**; `.env` is not a backend loader.
Stop and restart the launcher after changing them. Do not use `VITE_*` for secrets.

```powershell
# Only when your use qualifies under the provider's non-commercial free API terms:
$env:ATLAS_WEATHER_NONCOMMERCIAL_CONFIRMED = 'true'

& '.\Start ATLAS.cmd'
```

Existing OpenSky license confirmation, OAuth credentials, bounding-box validation
and daily credit budget remain mandatory. With that configuration, Live uses
OpenSky first, then adsb.lol on failure. An empty OpenSky success does not trigger
fallback. Authentication rejection pauses primary attempts for a day; other primary
failures back off and honor Retry-After. Authenticated OpenSky was not available
for a successful live check during that milestone.

## Data integrity, attribution and imagery

Real aircraft, orbital and weather exports remain conservatively disabled.
The existing USGS and synthetic-source export allowlist, 1000-record/2 MiB limits
and CSV formula protection remain. An adsb.lol ODbL license is not silently treated
as authorization to redistribute a mixed database. No raw provider observation feeds/caches, credentials or online tile files belong
in the Windows archive. Attributed review screenshots and aggregate verification
counts are included.

adsb.lol data: **adsb.lol contributors, ODbL 1.0**. The globe/Inspector show credit
with source/license links. CelesTrak, USGS and Open-Meteo attribution is retained. Esri World Imagery was investigated but **not enabled**: a publicly
reachable tile URL is not proof of authorization for arbitrary standalone use.
The available Esri guidance ties use to Esri software/subscription and requires
provider attribution. No unrestricted grant was established here. Offline Natural
Earth, optional OpenStreetMap and configured Cesium ion are preserved. Switching
imagery preserves the camera; no Google/paid map dependency was added.

## Review sources

Provider terms can change; the links below were reviewed for this milestone.

- [adsb.lol current API access, ODbL and 500/day keyless limit](https://www.adsb.lol/docs/open-data/api), [implementation/API documentation](https://github.com/adsblol/api).
- [Open-Meteo free API terms](https://open-meteo.com/en/terms).
- [CelesTrak GP data](https://celestrak.org/NORAD/documentation/gp-data-formats.php), [USGS event API](https://earthquake.usgs.gov/fdsnws/event/1/).
- [Esri basemap usage guidance](https://content.esri.com/arcgisonline/docs/tou_summary.pdf), [required imagery attribution](https://support.esri.com/en-us/knowledge-base/what-is-the-correct-way-to-cite-an-arcgis-online-basema-000012040).
- [God's Eye View data-source review](https://github.com/bilawalsidhu/gods-eye-view/blob/main/DATA_SOURCES.md), [aircraft provider](https://github.com/bilawalsidhu/gods-eye-view/blob/main/server/providers/aircraft/opensky.js), [ADSB field normalization](https://github.com/bilawalsidhu/gods-eye-view/blob/main/src/data/adsbLolFallback.js).

The reference project's MIT code grant and separate data licenses were reviewed.
Architectural ideas used here are independent layer loading, bounded regional
fallback, coalescing/caching, and explicit stale provenance. Its UI/code was not
copied. ATLAS's existing React/FastAPI/Cesium boundaries remain.

`websockets==16.0` is the only new dependency: the existing HTTP client does not
implement WebSockets. This maintained BSD client supports async cancellation,
compression and bounded receive buffers on CPython 3.12. It is pinned in runtime,
development lock and preview requirements and bundled as a Windows x64 wheel.


## Disabled integrations

AIS modules are retained only as an [isolated developer reference](ARCHIVED-AIS.md).
The active app does not mount AIS routes, create providers or include ship records
in Demo/history/search. Saved vessel switches and AIS shell settings are ignored.
