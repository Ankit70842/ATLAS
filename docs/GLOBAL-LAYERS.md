# Step 23 supersedes the original expansion UI

For current search, clustering, camera coverage and release verification see
[Step 23](STEP23-REVIEW.md). The historical description below records the first
expansion. Its 400-entry area UI and 22-link-only camera scope have been superseded.
The legacy base-catalog generator alone does not reproduce Step 23 enrichment;
review the pinned enriched snapshot and source hashes in STEP23-SOURCES.md before
a deliberate refresh.

# Global Intelligence Layers

Implemented 2026-11-19. Optional reference overlays complement the four existing
aircraft, satellite, earthquake and weather layers. Open **Layers → Global
intelligence layers**. Nothing in this expansion enables vessels, changes Step 21
aircraft regions, modifies stored ion credentials or grants new imagery rights.

## Use

- Enable **Airports** or **Ports**. ATLAS uses a bundled, dated snapshot even in
  Demo and Offline. These are genuine reference records, not synthetic fixtures
  and not live operations. Airports include large/medium facilities only.
- Move the globe, stop following/dragging, then use **Load map area**. The pinned
  area is ±10 degrees from its center, clipped naturally at the poles and wrapped
  at the dateline. It initially centers on 47 N, 8 E. At most 400 entries from
  each catalog are returned; distance ordering uses a local cosine approximation,
  not a geodesic nearest-airport service. Counts and truncation are shown.
- Find names/codes in **Find in loaded overlays**. The list shows up to 40 matches;
  the globe can display all returned markers. Select a result to locate it, or
  click a globe marker for its coordinates, metadata and source link. Colors:
  blue airports, green ports, orange hazards. Reference selection is separate
  from the tracking Inspector. Close the layers panel to see its globe card.
- Enable **Natural hazards** in Live for NASA EONET open wildfires, severe storms,
  volcanoes and floods with geometry in the last 30 days. Only the latest dated
  Point per event is displayed. Latest polygons are omitted, never converted to
  guessed centers. This is approximate event metadata, not fire perimeter,
  satellite hot spots, forecasts, severity estimates or emergency warnings.
- **Retry enabled overlays / read cache** retries local reads. NASA is shared
  across tabs/requests: one upstream attempt per 15 minutes, including failures,
  with longer HTTP 429 Retry-After respected. There is no timer polling. Upstream
  response size is capped at 2 MB and the query at 200 events. A valid empty feed
  stays empty. Errors never substitute demo records; older successes are labeled
  retained/stale with their fetch and original geometry dates.
- Offline reads server-memory hazards only; restart clears them. Demo has no
  fabricated hazards. Catalogs and camera links remain usable offline, but external
  viewers/source pages require internet. Enabling controls is session-only.
- Expand **Public cameras** for 22 official NPS viewer links. The published NPS
  directory lacks coordinates, so ATLAS does not plot camera markers. Images on
  the operator pages are nominally updated about every 15 minutes; they are not
  continuous video. ATLAS never embeds, proxies, polls or records camera media.
  Availability and image freshness are determined by the operator page.

These overlays use current reference information independently of the historical
tracking timeline. The global search/analytics/export and saved tracking library
retain their existing four-layer scope; overlay search is local to this panel.

## Sources, provenance and legal scope

| Data | Snapshot contents | Primary source / terms |
| --- | --- | --- |
| Airports | 5,282 large/medium airports; source coordinates, names, codes, municipality, country | [OurAirports data](https://ourairports.com/data/), public domain, community maintained and not for navigation |
| Infrastructure | 1,081 port locations; no vessel activity, capacity or operational status inferred | [Natural Earth ports](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/ports/), [public-domain terms](https://www.naturalearthdata.com/about/terms-of-use/); cartographic historical catalog |
| Public cameras | 22 US park/scenery viewer entries; no media copied | [NPS network](https://www.nps.gov/features/ard/webcams/), [published directory](https://www.nps.gov/featurecontent/ard/webcams/json/NPSsitelist.txt); links to operator, no media redistribution claim |
| Natural hazards | Open selected-category events, latest point/date, keyless API | [NASA EONET v3](https://eonet.gsfc.nasa.gov/docs/v3), [approximation disclaimer](https://eonet.gsfc.nasa.gov/what-is-eonet); event source details remain linked at NASA |

The bundled catalog records its UTC retrieval time, download URLs and SHA256
hashes of all three original source downloads. Raw downloads are not bundled.
The airports/ports API returns provenance. The snapshot was retrieved 2026-11-19;
retrieval date does not mean every source record was updated that day.

For a deliberate future refresh, run `python scripts/build-global-catalog.py`,
review counts, coordinates and source terms, rerun tests and rebuild the ZIP.
There is no automatic download at setup/start and no new dependency or API key.
Hazard request backoff is per backend process and resets on restart; there is no
claim of a NASA contractual quota or shared-IP accounting. Existing persisted
aircraft quotas and polling remain unchanged.

ARGOS ATLAS's [public product description](https://argosatlas.com/) was reviewed
for high-level ideas: infrastructure context, official camera discovery and
source-linked natural events. Its stated coverage was not independently audited.
No ARGOS code, API, assets, catalogs or design were reused. Power plants, dams,
cables, conflict intelligence, AI, private cameras, ATC audio and worldwide camera
coverage are outside this focused expansion. Direct camera media integration is
deferred until a provider supplies coordinates and explicit reuse terms.

## Preservation and verification

The minimalist Cesium viewer, camera/follow behavior, Step 21 pinned aircraft
regions, DPAPI storage, permitted HD restrictions, offline basemap, Windows
launchers and configured port 8002 are preserved. Airports/ports do not change
the existing aircraft/satellite tracking imagery gate. There is no new tracking
extrapolation, vessel activation, provider rotation or credential handling.

See `GLOBAL-LAYERS-REVIEW.md` and `GLOBAL-LAYERS-MEASUREMENTS.json` for actual
checks, browser coverage, ZIP verification and remaining limitations.
