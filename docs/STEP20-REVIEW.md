# Step 20: Aircraft and satellite tracking

> Historical Step 20 evidence: the later [application simplification](SIMPLIFICATION-REVIEW.md) removes Ships and limits current tracking-imagery gating to aircraft and satellites.


## Behavior and boundaries

The compact Inspector offers Follow/Stop, above or behind-ground-track for
aircraft with a reliable heading and speed above 10 m/s, an orbital satellite
perspective, and Return to overview. Wheel and camera-button zoom preserve follow.
Manual canvas gestures cancel it. Exit restores the world reference frame while
preserving the camera's world position. Search uses loaded callsigns/ICAO24 and
names/NORAD IDs; it does not query a global aircraft catalog.

The camera controller updates at most about 30 times/second without React updates
per frame. It reads existing selected entities; refreshes reuse markers. Follow
stops on selection change, filtering, missing/expired observations, provider errors,
invalid/stale satellite predictions, mode/timeline changes and location navigation.
Aircraft older than 60 seconds are labeled old and held. A last observation can
remain selected/followed for at most five minutes. Aircraft polling remains
at least 180 seconds after request completion, CelesTrak downloads two hours,
local satellite recomputation ten seconds.
Provider cooldowns remain enforced.

Aircraft Inspector values are source observations. Valid arrivals interpolate for
**650 ms**, then hold: maximum 240-second observation gap, at most 400 m/s plus
1 km tolerance, no extrapolation. Longitude and heading take the shortest wrap
path, with altitude preserved. Backwards-time, stale and unreasonable jumps snap
to the source position. Trails contain only retained source observations for the
selected ICAO24/source. Gaps above 240 seconds, antimeridian crossings and
unreasonable jumps split the drawing. Retention remains two hours, 60 samples per
aircraft, 5,000 records and 8 MiB overall. No route is invented when history is
unavailable. Demo trails are synthetic. History remains process-local and is lost
when the backend restarts.

The selected satellite's altitude orbit has 271 SGP4 samples every 30 seconds from
45 minutes before to 90 minutes after prediction time. Past predictions are cyan,
future predictions magenta; the surface ground track remains available. Sampled
Earth-fixed positions drive smooth display between responses. These are SGP4
predictions, never observed telemetry. Hiding paths preserves sampled motion.
Invalid, expired or incomplete paths fail explicitly. Stale elements disable
follow. Demo retains its historical elements and simulated clock. Tests exercise
LEO, near-GEO and eccentric inclined orbital characteristics with real propagation.

## Imagery, licensing and credentials

Cesium's [content usage guide](https://cesium.com/learn/ion/content-usage-and-attribution-guide/)
restricts Bing assets for asset tracking; see also the
[Bing terms](https://cesium.com/legal/terms-for-bing/). ATLAS substitutes EOX whenever
aircraft, satellite or ship layers are enabled, including Demo. The saved ion
preference is retained; disabling all three restores HD exploration. No
Bing-plus-tracking benchmark is presented as authorized. EOX is a global 2016
Sentinel-2 mosaic, generally about 10 m, with variable detail and vintage; it is
not a building-level aerial substitute. Attribution and offline fallback remain.
Terrain is independently optional.

Step 19.1 DPAPI CurrentUser storage, private local broker, restricted public
read-only token, replacement/removal and packaged port **8002** are preserved.
There is no new plaintext storage, token bundling or origin change. Unit tests
require no provider credentials. No dependencies were added.

## Verification

Chromium checks ran at **1920 x 1080, 1366 x 768, 1280 x 800 and 390 x 844**.
A sustained live check exposed a pre-existing timer edge: a periodic request could
reach the server just before its 180-second cooldown and silently receive the old
snapshot for another interval. Polls now schedule after request completion and
share an in-flight camera-triggered load. A fake-clock regression verifies the
full post-completion interval and no timer rearming after unmount. This reduces
redundant early local requests without bypassing provider limits.

Aircraft search, above/behind follow, manual cancellation, camera-preserving exit,
satellite paths and motion, path toggle, Offline cancellation and a controlled
503 outage passed. All four sizes had no horizontal overflow. The complete
tracking browser run recorded zero page errors. Search, marker allocation and
selection remain stable across refresh in the regression tests.

The real Dallas-area adsb.lol feed returned 252 aircraft during UI verification;
N1563R showed real position, speed, heading, freshness and two retained source
observations. The separate performance run had **239 real aircraft, 17 current
CelesTrak satellite predictions and 175 earthquake records**. OpenSky was not
configured; the existing adsb.lol fallback supplied real observations. ISS/ZARYA
NORAD **25544** used 10-hour-old elements with explicit SGP4 provenance: two
altitude path segments were present and its follow camera traveled about **20.5 km
in 2.2 seconds**. This verifies predicted motion, not live satellite telemetry.

At 1366 x 768 in this installed headless Chrome session, each measured real-data
window lasted five seconds after settling:

| Measurement | Terrain off | Terrain on |
| --- | ---: | ---: |
| Actual terrain provider | EllipsoidTerrainProvider | CesiumTerrainProvider |
| Median render interval | 6.90 ms | 6.90 ms |
| 95th-percentile render interval | 7.90 ms | 8.50 ms |
| Maximum render interval | 11.40 ms | 14.50 ms |
| Six 239-marker update calls | 1.80?6.10 ms | 1.70?4.90 ms |
| JS heap before / after | 76.3 / 89.4 MB | 82.6 / 70.5 MB |
| Observed long tasks | 0 | 0 |

The followed aircraft remained centered to below 0.001 pixel during these held
observation windows. This is a camera stability measurement, not a claim about
GPS accuracy. A separate **200-aircraft explicitly synthetic Demo** stress feed
exercised controlled refreshes with satellite/quake overlays and terrain off/on;
its maximum observed frame interval was 28 ms. Raw counts, timings and memory
samples are in [STEP20-MEASUREMENTS.json](STEP20-MEASUREMENTS.json). They describe
this machine and short headless sessions; they do not establish a performance
improvement, a hardware-independent frame rate or a long-duration leak guarantee.
Cesium may render faster than the follow controller's camera-update cadence.
The real-data tracking run made **zero Bing requests**. A final sustained run
returned 288 aircraft and followed **ENY3586 / a3899d** across observations at
15:53:28.486 and 15:56:28.630 UTC (180.144 seconds apart). Selection and Follow
remained active; the camera moved **33.77 km**, and the Inspector showed three
retained observations. This exercises the corrected normal refresh timing with
real source arrivals, not a replay. A final browser regression also verified that
HTTP-200 snapshots marked with provider errors stop Follow and disable its button,
and that an unavailable orbit disables satellite follow.

Frontend lint, strict TypeScript, format check, **224 tests across 42 files** and
production build passed. Backend Ruff lint/format and **283 tests** passed with
two opt-in tests skipped; the native Windows ZIP suite then passed **18/18** with
fresh extraction, offline installation of the 19 wheel files, quoted paths,
Start, graceful shutdown and released port. The DPAPI test needs the real Windows
user profile; the restricted process could not run it, and the user-context run
passed. Existing warnings remain: the large lazy Cesium bundle, two backend
deprecations and an initial pytest-cache permission warning in the user-context
run. No warning was hidden through dependency changes.

Development HD verification passed automatic DPAPI loading, browser refresh,
three backend restarts, Settings replacement/removal/restoration, terrain loading
and cancellation of delayed provisioning in Offline. No plaintext import file was
recreated. The fresh packaged build also loaded 304 real aerial tile responses
and 27 terrain responses, survived browser refresh and backend restart on the
existing per-user port **8002**, and passed all four viewport checks with zero
browser errors. HD was tested with mobile layers off, separately from tracking.

Final screenshots:

- [HD exploration from the packaged build](screenshots/step20-hd-packaged.png)
- [Real aircraft followed across provider refresh](screenshots/step20-real-follow-refresh.png)
- [Real aircraft Inspector and follow](screenshots/step20-live-aircraft.png)
- [Real aircraft with terrain](screenshots/step20-live-terrain.png)
- [Real ISS orbit and follow](screenshots/step20-live-satellite.png)
- [200-aircraft synthetic stress feed](screenshots/step20-200-aircraft.png)
- [Desktop orbit controls](screenshots/step20-satellite-1366.png)
- [Mobile Inspector](screenshots/step20-satellite-390.png)

## Remaining limits

Anonymous regional aircraft coverage is incomplete, delayed and changes with
contributors. The 180-second cadence means positions are held much of the time;
650 ms arrival interpolation does not create continuous new observations. Trails
need actual retained observations and disappear on backend restart. Satellites
are SGP4 predictions with element-age uncertainty. Uniform global building-level
imagery is not guaranteed and Bing is not used with tracking layers. Terrain and
EOX need network access and retain explicit offline/error fallbacks. Windows Setup can hit the platform's path-length limit when an extraction is
nested too deeply; native Setup passed in a shorter fresh path with spaces. Use
a reasonably short extraction path; no Windows system settings were changed.
The artifact is a local Windows preview, not an operational monitoring service.



## Windows artifact

The rebuilt artifact is `dist/ATLAS-v0.2.0-Windows-Local-Preview.zip`, with its
`.zip.sha256` sidecar. Final documentation/screenshot serialization preserves all
405 native-tested runtime/wheel members byte for byte. ZIP CRC and manifest hashes
are checked, as are original-token, local-configuration and QA-debug exclusions.
No push, tag or GitHub release was performed. Owned QA browsers and servers are
closed. The completed implementation stops at Step 20.
