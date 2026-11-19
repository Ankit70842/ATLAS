# Licensing and attribution

No project-wide license grant was present in the ATLAS repository at preparation.
This preview does not invent one. Obtain the owner's license decision before
public redistribution; third-party licenses remain independently applicable.

The bundle preserves Cesium's LICENSE.md, ThirdParty.json and ThirdParty.extra.json
under `frontend/dist/cesium`; those notices cover its assets and bundled code.
`notices/npm` includes metadata/license texts for frontend production dependencies.
Python wheels preserve their respective `.dist-info` license and metadata files.
Natural Earth is public domain; attribution remains visible in the application.

| Integration | Release status and restrictions |
| --- | --- |
| adsb.lol | Keyless regional API, ODbL 1.0 attribution visible; 500/day/IP currently documented. Conservative local quota/cooldown; real exports remain disabled. |
| AISStream | Optional free-account key, server-side bounded WebSocket only. Mock lifecycle verification; authenticated live success unverified. No key/data bundled; real exports disabled. |
| OpenSky | Optional authenticated integration; operational/disclosure license confirmation required. Authenticated success unverified; synthetic demo available. Real export disabled. |
| CelesTrak | Optional STATIONS snapshot with persisted refresh guard; calculated SGP4 positions, not observations. Step 16 real STATIONS retrieval verified; historical synthetic clock fixture bundled. Real export disabled. |
| AISHub | Contributor/account and private-display/history permission required. No live verification; synthetic demo available. Raw redistribution/export disabled. |
| Open-Meteo | Non-commercial free API with explicit confirmation and CC BY attribution. Step 16 bounded real model-current response verified in QA; synthetic demo remains separate. Real export conservatively disabled. |
| USGS | Optional bounded public catalog; attribution preserved and export allowed within limits. Step 16 real catalog retrieval verified; synthetic demo available. |
| OpenStreetMap | Optional online tiles; Step 14 verified six headed city tiles. No release-specific live request claimed. Visible contributors/ODbL credit, native HTTP caching, no scraping/bulk download. No tiles bundled. |
| Cesium ion | Optional eligible account/public read-only token saved with Windows DPAPI per user. Step 19 verifies real Bing Aerial and World Terrain; detail/vintage/quotas vary. Bing/ion/supplier credits retained. No token or tile cache bundled; attributed application review screenshots included. See STEP19-REVIEW.md and LOCAL-ION-CONFIG.md. |
| Natural Earth | Bundled offline public-domain imagery with visible credit. No account required. |

Provider access, rate limits and terms can change. Existing README links describe
the bounded previous reviews; this milestone does not grant access or approve
redistribution of restricted data. No real provider datasets, caches or tiles are
included. Satellite demo elements are the existing explicitly identified fixture.
The two Step 16 review screenshots are rendered produced works with visible source
attribution, rather than raw provider databases or bundled online map imagery.

Primary terms: [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/),
[OpenSky](https://opensky-network.org/about/faq),
[CelesTrak](https://celestrak.org/NORAD/elements/),
[AISHub](https://www.aishub.net/),
[Open-Meteo](https://open-meteo.com/en/terms),
[USGS](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits),
[OSM tile policy](https://operations.osmfoundation.org/policies/tiles/),
[Cesium ion](https://cesium.com/legal/terms-of-service/).

Step 16 access/architecture review and current live verification limits:
[Live data](LIVE-DATA.md), [v0.2.0 verification](RELEASE-v0.2.0.md).
`websockets==16.0` adds a BSD-licensed Python runtime wheel; wheel metadata retains
its license. Esri was investigated but not enabled without suitable authorization.


## Step 17 imagery review (2026-11-15)

`frontend/public/imagery/blue-marble.png` is the unmodified 2048x1024 global
composite from [NASA SVS item 2915](https://svs.gsfc.nasa.gov/2915/), downloaded
from https://svs.gsfc.nasa.gov/vis/a000000/a002900/a002915/bluemarble-2048.png.
SHA256: `ae6214b078ed0864c96f74bcb10ae3021f6eb116f8059797efe0fa9ea8b89d35`.
[NASA SVS terms](https://svs.gsfc.nasa.gov/help/) permit download, use and
redistribution of public-domain content unless otherwise noted. This still image
has no separate copyright restriction or audio. Required/requested credit is shown
in Cesium: NASA/Goddard Space Flight Center Scientific Visualization Studio;
Blue Marble data courtesy Reto Stoeckli (NASA/GSFC) and NASA Earth Observatory.
This is a static historical composite, not live imagery, terrain or 3D buildings.
Natural Earth remains installed and available as fallback and a selectable basemap.

Esri World Imagery remains deferred. The current [imagery service contract](https://developers.arcgis.com/rest/basemap-styles/arcgis-imagery-webmap-get/)
and [basemap access/attribution documentation](https://developers.arcgis.com/documentation/mapping-and-location-services/mapping/basemaps/introduction-basemap-styles-service/)
describe authenticated access and Esri/provider attribution. An anonymously reachable
legacy URL does not establish unrestricted standalone rights for this preview.
No Esri tiles were requested, cached or bundled and no access token was invented.

[Cesium OSM Buildings](https://cesium.com/platform/cesium-ion/content/cesium-osm-buildings/)
can be accessed with an ion account subject to its plan/quotas, but consists of
OpenStreetMap building geometry, not photorealistic textured buildings. Terrain
and buildings add service, account and GPU dependencies, so remain deferred.
[Google Photorealistic 3D Tiles](https://developers.google.com/maps/documentation/tile/3d-tiles)
requires billing/API setup and is outside this milestone's no-mandatory-paid-access
scope. OSM street maps and optional ion aerial imagery remain opt-in with credits;
no restricted online imagery is bundled, scraped, bulk-downloaded or redistributed.
# Step 18 imagery and terrain review (2026-11-16)

EOX Sentinel-2 cloudless **2016 only** is optional remote imagery under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Required visible credit:
EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified
Copernicus Sentinel data 2016). The [official service capabilities](https://tiles.maps.eox.at/wmts/1.0.0/WMTSCapabilities.xml)
identify this vintage/license; the [provider FAQ](https://cloudless.eox.at/documentation/faq)
permits embedding the 2016 public endpoint, including commercial apps, with
reasonable traffic and no SLA/rate assurance. Fair use applies. Newer vintages
are not equivalent licenses and are not integrated. No imagery tiles are bundled
or harvested; screenshots are attributed views within ATLAS. Source images remain
their providers' work and licenses, separate from the project source code.

Esri World Imagery remains unimplemented: no appropriate standalone anonymous
authorization established from the [official service access documentation](https://developers.arcgis.com/documentation/mapping-and-location-services/mapping/basemaps/introduction-static-basemap-tiles-service/)
and [applicable terms](https://developers.arcgis.com/documentation/terms-of-use/).
No Esri tile caching, prefetching or packaging was introduced.

Optional Cesium World Terrain uses the user's public read-only ion token and
Cesium's provider credit chain. [Account eligibility/quotas](https://cesium.com/platform/cesium-ion/pricing/)
and [terms](https://cesium.com/legal/terms-of-service/) apply. Google Photorealistic
3D through ion is an account-dependent option investigated, not implemented or
authenticated here. There is no direct Google Maps dependency. See
[Step 18 review](STEP18-REVIEW.md) for token workflow, screenshots and verification.


## Global reference layers (2026-11-19)

OurAirports large/medium airport data and Natural Earth port locations are public
domain. Bundled records retain source links, UTC retrieval time and original
download SHA256 hashes. NPS camera metadata is an official viewer link directory;
no imagery/video is copied or redistributed. NASA EONET v3 metadata is attributed
to NASA and retains geometry dates and event links; it is approximate information,
not an official spatial/temporal warning product. See [sources, terms and usage
limits](GLOBAL-LAYERS.md). ARGOS ATLAS was reviewed for high-level product ideas
only; no code, design, assets or catalogs were reused. Existing imagery permissions
and aircraft quota requirements remain unchanged.


## Step 23 reference enrichment

Natural Earth populated places and country polygons and OurAirports country fields
are public-domain metadata. Port country context is a conservative cartographic
point join, not a jurisdiction claim. GeoNet / Earth Sciences New Zealand camera
mount/view metadata is attributed under CC BY 3.0 NZ; see
[GeoNet data policy](https://www.geonet.org.nz/policy). We acknowledge the GeoNet
programme and its sponsors NHC, Earth Sciences NZ, LINZ, NEMA and MBIE. Only official
viewer links/metadata are used; no camera imagery or stream is redistributed.
TrafficWatchNI and JMA entries are external directories, not camera-count claims.
Full source URLs/hashes and reuse/availability limits: [Step 23 sources](STEP23-SOURCES.md).
