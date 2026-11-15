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
| Cesium ion | Optional account/token/content terms; authenticated success unverified. No token or ion imagery bundled. |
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
