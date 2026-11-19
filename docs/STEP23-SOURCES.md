# Step 23 source assessment

2026-11-19: OurAirports airport/country metadata and Natural Earth populated places
and country polygons are public-domain reference data. Original coordinates are
unchanged. Port country context is a point-in-country join against Natural Earth
10m polygons; 642 of 1,081 match. Offshore/ambiguous/unmatched points remain unknown;
no nearest-country or jurisdiction guess is made. These names are cartographic
context, not a statement about disputed sovereignty. Source URL/hash provenance
is retained in the bundled catalog and exploration-index response.

GeoNet / Earth Sciences New Zealand publishes camera mount/view metadata in
https://github.com/GeoNet/delta and documents current viewer IDs at
https://www.geonet.org.nz/data/types/camera . Eleven official individual viewer
pages returned HTTP 200. Active mount coordinates are WGS84, not volcano summit
coordinates. Same-mount views remain distinct views. Attribution: GeoNet / Earth
Sciences New Zealand, CC BY 3.0 NZ; policy https://www.geonet.org.nz/policy . Only
viewer links and metadata are used; no camera media is embedded, polled or stored.
Link validation does not establish stream availability or image freshness.

Existing 22 NPS viewer links remain unlocated: their source directory lacks camera
coordinates. Two additional official directory links validated HTTP 200: Northern
Ireland's Department for Infrastructure (TrafficWatchNI) and Japan Meteorological
Agency volcano cameras. These are directories, not added camera counts or markers.
Traffic Scotland's official directory and copyright/developer guidance were
reviewed, but link validation received HTTP 403. It is deferred; no restricted
FTP credentials, image hotlinking or access workaround was attempted.

NASA EONET remains opt-in with its existing cache, 429 Retry-After, response bounds,
latest-Point-only normalization and memory-only offline retention. Its positions
and geometry times are approximate metadata, not warning/perimeter/forecast data.
No aircraft quota, retention policy or provider request interval is altered.

ARGOS ATLAS's public product description was reviewed for high-level discovery,
nearby context and source-linked layer ideas. No ARGOS code, UI, assets, branding,
private API or catalog was used. Source coverage claims were not independently
verified. The implementation reuses ATLAS components and its own existing viewer.
