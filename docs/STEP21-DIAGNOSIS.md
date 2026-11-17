# Step 21 diagnosis (before implementation)

The initial frontend data focus is hardcoded to 47 N, 8 E (near the Home
camera at 47 N, 8 E, 12,500 km). The backend Live headers default to the same
focus; RegionalAircraftProvider's standalone 20 N, 25 E fallback is replaced
by headers before normal Live fetches. There is no worldwide aircraft query.

Telemetry picks the viewport center on the ellipsoid, falling back to the camera
subpoint when looking into space. A rounded one-degree focus change starts a
1.2-second timer, then useLiveLoading adds 1.5 seconds. These timers do not wait
for camera moveEnd; follow movement and a slow continuous drag can fire them.
The backend rounds/clamps the center and queries adsb.lol at 180 nautical miles,
then clips responses to a four-by-four-degree box (16 sq degrees). Thus a
regional concentration at global zoom is expected; it is not marker clustering
(the aircraft layer uses distinct entities, without Cesium clustering).

A real bug compounds this: regional_focus changes provider.bbox but there is
only ONE service snapshot. During its 180-second global cooldown the route
returns that previous snapshot, without associating it with the requested region.
An in-flight change is simply ignored. Failed requests retain previous results.

OpenSky is a primary source, adsb.lol a fallback, not a merge. Valid OpenSky zero
results do not fall back. Sources stay separate in identities/history. The
normalizer validates WGS84 latitude/longitude; adsb.lol feet become metres,
knots become m/s; OpenSky already uses metres/m/s. Cesium receives longitude,
latitude, metres in that order. Entities key by source/id and ingestion deduplicates
that identity by newest timestamp. No evidence of all aircraft sharing a position.
Real provider/render-coordinate comparisons are still required.

Existing 180-second polling could consume 480/day, leaving little room under the
current documented adsb.lol 500/day/IP quota. Navigation should choose a candidate
region without network access; an explicit refresh commits it. Bounded per-region
snapshots, serialized changes, a shared cooldown/quota and slower polling are needed.

Official references reviewed 2026-11-17:
- https://www.adsb.lol/docs/open-data/api — 500/day/IP unauthenticated, UTC reset,
  429 Retry-After, ODbL 1.0. Shared IP usage remains outside ATLAS accounting.
- https://openskynetwork.github.io/opensky-api/rest.html — OAuth2, small-area credit
  cost 1 (<=25 square degrees), quota buckets, rate-limit headers and units.

This diagnosis precedes runtime behavior changes. Initial screenshot: screenshots/step21-before-unavailable.png (sandbox denied provider access).
The populated before image in STEP21-REVIEW.md was later captured from the unchanged
pre-Step-21 commit in an isolated checkout, without changing development history.
