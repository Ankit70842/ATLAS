# Live data (Step 16)

The toolbar **Data** selector chooses **Live**, **Demo**, or **Offline**. This is
independent of **Live/current** on the UTC timeline, which selects the time being
displayed. Mode and individual layer switches persist in this browser/origin.
Invalid stored values use defaults; unavailable storage makes changes session-only.

Live is the first-launch preference. Aircraft, satellites, earthquakes and weather
are enabled initially; ships remain off until configured. Enable any layer in the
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
| Aircraft | adsb.lol, limited keyless API; OpenSky is primary when explicitly authorized and configured | Four-degree latitude/longitude cell around the settled camera focus, clipped at poles and wrapped at the dateline. adsb.lol point query radius 180 nautical miles; results clipped to the cell, capped at 500. Three-minute minimum across regions/tabs; process-local 480/day UTC budget below the documented 500/day/IP allowance. Failures back off up to one hour; Retry-After can extend to one day. |
| Satellites | CelesTrak keyless STATIONS group | Up to 50 stations by default (existing maximum 100), not a complete satellite catalog. One persisted two-hour download guard. Local SGP4 position calculation every ten seconds while active. Non-200 responses halt downloads for operator review, preserving the existing restriction. |
| Earthquakes | USGS keyless public catalog | Past 24 hours initially; advanced 1/7/30-day windows, depth/magnitude/search filters and clustering retained. Latest 1000 events, so long windows can truncate. Five-minute automatic refresh; one upstream request/minute shared across windows. |
| Weather | Open-Meteo keyless **non-commercial use only**, explicit server confirmation retained | Settled camera focus or selected location. Camera cells rounded to degrees; backend cache keys to 0.1 degree for manual queries. 1.2-second camera debounce and 1.2-second weather debounce; ten-minute/32-cell cache. Existing 60-second global request guard and conservative 180-cost/day budget remain. Regional overlay can request nine discrete samples, not global coverage. |
| Ships | AISStream free account/key, or existing authorized AISHub contributor account | AISStream one backend WebSocket with bounded camera subscription. Poll latest observations every 30 seconds; lease expires after 75 seconds without active refresh. Queue 16 frames / 64 KiB each; up to 500 contacts, ten-minute contact expiry. Reconnect delay 2–60 seconds; rejected credentials halt until restart. Disable/hide/history/mode change closes owned stream; shutdown cancels it. AISHub retains its server-configured region and quotas. |

The home camera faces central Europe at 15,000 km altitude. Aircraft coverage is
regional even when the whole Earth is visible. Motion is not extrapolated into
invented paths. Heading-aware markers, observation timestamps/age and source names
remain available in the Inspector. No military filter is offered because this
adapter does not establish reliable classification.

Satellite positions and ground tracks are **calculated predictions**, not direct
observations. Element epoch, age, category (currently Stations), SGP4 time and
source remain inspectable. Weather is **model-current estimates**, not station
observations or a separate forecast product. USGS timestamps describe earthquake
occurrence and revision, not application retrieval. Ships/trails contain actual
retained reports only; lines do not establish a complete route or safe navigation.

Selecting or entering an explicit weather location pins those coordinates. Camera
updates do not replace that choice. **Follow camera focus** in advanced Weather
controls resumes automatic camera sampling.

Status meanings: LIVE means a successful real-source snapshot, including zero
results; it does not certify uninterrupted coverage or each object's freshness.
LOADING, STALE, ERROR, DEMO, OFFLINE and KEY REQUIRED are distinct. Observation and
element timestamps provide finer freshness information. Stale snapshots are retained
after provider failures within existing observation retention limits. Unconfigured
weather explicitly requests configuration rather than claiming a live connection.

## Configure weather and ships securely

These are **backend shell environment variables**; `.env` is not a backend loader.
Stop and restart the launcher after changing them. Do not use `VITE_*` for secrets.

```powershell
# Only when your use qualifies under the provider's non-commercial free API terms:
$env:ATLAS_WEATHER_NONCOMMERCIAL_CONFIRMED = 'true'

# Optional ships: create a free account using GitHub at https://aisstream.io
# Open API keys / Account, create a key, and keep it private.
$env:ATLAS_AISSTREAM_API_KEY = '<your private key>'
& '.\Start ATLAS.cmd'
```

In Layers, enable Ships. Missing configuration shows **API key required**, never
synthetic traffic. AISStream receives one bounded subscription with position-report
message types; vessel name, MMSI, course, speed and navigation status are used when
available. Direct browser WebSockets are prohibited by AISStream and are not used.
Server errors never include key values. Current official limits allow at most three
connections per IP/account; ATLAS uses one per backend process. Multiple ATLAS
processes share your provider/IP allowance; do not launch many copies.

Existing OpenSky license confirmation, OAuth credentials, bounding-box validation
and daily credit budget remain mandatory. With that configuration, Live uses
OpenSky first, then adsb.lol on failure. An empty OpenSky success does not trigger
fallback. Authentication rejection pauses primary attempts for a day; other primary
failures back off and honor Retry-After. AISHub configuration remains documented
in the earlier README provider section. Neither authenticated provider was available
for a successful live check during this milestone.

## Data integrity, attribution and imagery

Real aircraft, maritime, orbital and weather exports remain conservatively disabled.
The existing USGS and synthetic-source export allowlist, 1000-record/2 MiB limits
and CSV formula protection remain. An adsb.lol ODbL license is not silently treated
as authorization to redistribute a mixed database. No actual provider observations,
credentials, caches or online tiles belong in the Windows archive.

adsb.lol data: **adsb.lol contributors, ODbL 1.0**. The globe/Inspector show credit
with source/license links. CelesTrak, USGS, Open-Meteo and maritime attribution is
retained. Esri World Imagery was investigated but **not enabled**: a publicly
reachable tile URL is not proof of authorization for arbitrary standalone use.
The available Esri guidance ties use to Esri software/subscription and requires
provider attribution. No unrestricted grant was established here. Offline Natural
Earth, optional OpenStreetMap and configured Cesium ion are preserved. Switching
imagery preserves the camera; no Google/paid map dependency was added.

## Review sources

Provider terms can change; the links below were reviewed for this milestone.

- [adsb.lol current API access, ODbL and 500/day keyless limit](https://www.adsb.lol/docs/open-data/api), [implementation/API documentation](https://github.com/adsblol/api).
- [AISStream official server-side authentication, subscriptions and connection limits](https://aisstream.io/documentation), [free API/account](https://aisstream.io/).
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
