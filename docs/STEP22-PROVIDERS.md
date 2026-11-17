# Step 22 provider retention assessment

Reviewed 2026-11-17 before enabling persistent live-source storage.

| Source | Assessment and implemented policy |
| --- | --- |
| adsb.lol | The [official API page](https://www.adsb.lol/docs/open-data/api) identifies ODbL 1.0. The [license](https://opendatacommons.org/licenses/odbl/1-0/) permits copying and use, with attribution and conditions for public reuse/redistribution. ATLAS retains already-received observations locally with source/license notices, a conservative 24-hour default, and no new data-collection requests. This assessment treats private local retention as permitted under that license; it does not grant unrelated privacy/data rights or permission to redistribute a mixed database. Real-data export restrictions remain. |
| OpenSky | The [current terms](https://opensky-network.org/about/terms-of-use) require written licensing for operational API use and impose purpose, sharing and deletion conditions. Existing live authorization is not interpreted as retention permission. OpenSky records and source identities are excluded from the persistent library. Existing process-local authorized-provider behavior remains. No new OpenSky persistence override is added. |
| CelesTrak | The [usage policy](https://celestrak.org/usage-policy.php) emphasizes caching, requesting only needed data once per update, and stopping after errors. Retention of already-used GP metadata for local prediction/review is consistent with that caching policy; this is an implementation assessment, not a general redistribution license. ATLAS archives bounded GP/OMM versions and actually generated SGP4 samples locally, with epoch, calculation time and attribution. It makes no additional historical-download requests. These are predictions, not observations. Raw element sets, local histories and user databases are excluded from the ZIP. |
| Demo | Explicitly synthetic ATLAS fixtures are kept in a separate namespace, always labeled synthetic. They are never promoted to live-source observations. |
| USGS / Open-Meteo / imagery | No new persistent weather, earthquake or map-tile collection. Existing source/export policies remain. Bing tracking restrictions still select EOX for mobile-object layers; HD exploration requires those layers disabled. |

The archived observation/GP database has configurable 1-168-hour retention,
24 hours by default. Watchlists keep user-chosen permitted identities; investigation
notes/references are user-owned metadata and can outlive the referenced samples.
References do not pin provider data beyond retention. Deleted/expired samples
stay unavailable. Clear History removes archive observations/predictions/GP rows,
while preserving watchlist identities and investigation notes.

The operational CelesTrak cache is separate from the history archive and now lives
under `%LOCALAPPDATA%/ATLAS/cache/satellites.json`. Existing cache content and rate-
limit/halt guards migrate without resetting them; the legacy file is not deleted.
Clear History does not remove the active propagation cache. Source epoch limits
and the existing provider refresh/error policy still apply.

No observation database contains API credentials. Existing DPAPI storage and the
separate adsb.lol quota ledger are unchanged. No provider polling interval is
shortened, and opening the library, a watchlist or an investigation requests only
local storage. Export behavior remains conservative; this milestone does not add
observation-database export or public publishing.
