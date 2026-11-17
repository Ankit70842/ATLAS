# Dormant AIS integration reference

Ships/Vessels are removed from the current ATLAS application. These integration
modules and their tests are retained for possible future work; this is not Step 21.
There is no AIS UI, active provider pool, startup import, registered route or
maritime timeline series. Old browser preferences and AIS environment variables
cannot activate the shipped application. No credentials were deleted or changed.

Retained frontend modules: `features/intelligence/MaritimeContext.tsx`,
`useMaritime.ts`, `maritime.ts`, `MaritimeControls.tsx`, fixtures,
`features/inspector/MaritimeInspector.tsx` and `features/globe/vesselLayer.ts`.
They are disconnected from the application import graph and production JS.

Retained backend modules: `app/api/maritime.py`, `app/intelligence/maritime.py`,
`maritime_history.py`, `maritime_demo.py`, `aisstream.py`, and the isolated
`optional_maritime.py` factory/lifecycle. The main application does not import or
mount them. Common loopback checks now live in `app/local_access.py`, so using
weather, earthquakes and timeline cannot initialize AIS as a side effect.

The old provider/API tests run against an explicitly isolated FastAPI instance.
Provider parsing, limits, cancellation and authentication tests remain. Any future
reactivation requires deliberate application wiring, product approval and fresh
provider licensing/access review; no environment-only enable switch is supplied.

## Historical Step 9 implementation notes

The following notes record the earlier implementation. Their setup commands and
UI descriptions do not enable or describe the current application.

## Maritime observations and historical trails (Step 9)

The maritime provider independently uses the Step 6 normalized models, provider
protocol, ingestion/cooldown service and source-status contracts. No new dependencies
or database were added. Set these in the **backend shell**; the backend does not load
root `.env` files:

```powershell
$env:ATLAS_MARITIME_MODE = 'demo' # off (default), demo, or aishub
```

Enable Maritime in Layers, then **Check maritime status** for the retained cache or
**Refresh vessels** for an explicit ingestion cycle. Neither enabling the layer nor
moving the camera contacts the AIS provider. There is no automatic maritime polling.
Demo mode contains six labelled synthetic identities: cargo, tanker, passenger,
fishing, unspecified and an antimeridian example. Five synthetic historical samples
per vessel use a fixed 2026-01-01 UTC clock; they never represent live AIS and are
never substituted automatically after live-source failure.

Provider choice: [AISHub's documented HTTP snapshot API](https://www.aishub.net/api)
fits the existing ingestion boundary and includes static/voyage fields alongside
positions. [AISStream](https://aisstream.io/documentation) was considered; its
server-side WebSocket subscription requires a connection/reconnect lifecycle that
is unnecessary for this manual-refresh milestone. AISHub supplies latest reports,
not complete historical voyages; ATLAS history starts with observations it ingests.
Coverage depends on volunteer receivers, not a guarantee of free global service.

For optional AISHub access, set `ATLAS_MARITIME_MODE=aishub`, a server-only
`ATLAS_AISHUB_API_KEY`, `ATLAS_AISHUB_LICENSE_CONFIRMED=true`, and
`ATLAS_AISHUB_BBOX='{"south":51.0,"west":4.0,"north":52.0,"east":5.0}'`.
An eligible contributor account/approved API access is required. Confirm that your
account terms authorize this private use, history and display; the flag is not a
licence. [AISHub terms](https://www.aishub.net/terms), reviewed 2026-11-15, require
credit near public displays and prohibit redistribution of raw messages, vessel
positions and tracks. Live data displays include **Data: AISHub contributors** with
a link. The maritime API is local-only, including reads/history, and is not an
export or public redistribution API. Public hosting requires separate provider-use
review and an authenticated gateway. Do not share the key or log upstream URLs,
which contain its provider-required query parameter. No live credentials or live
AIS response were available for verification.

The fixed HTTPS endpoint uses human-readable JSON, no redirects, an eight-second
HTTP timeout, a 2 MB/500-record ceiling and no automatic retries. Provider requests
are at least 60 seconds apart; `ATLAS_AISHUB_DAILY_REQUESTS` defaults to 100 (1–1440).
429/Retry-After, provider errors, cancellation and malformed batches retain previous
observations without synthetic fallback. Local quota/cache state resets on restart;
run one live process and coordinate the account quota with other clients. Do not
restart to bypass limits. Configured bounds are at most 25 square degrees, with
spans at most 10 degrees. Crossing the antimeridian alternates one half per manual
cycle to preserve the account's one-request/minute allowance. Recent observations
from both halves remain available; coverage is disclosed in Layers.

Models validate nine-digit nonzero MMSIs, finite bounded coordinates/numbers, UTC
observation times and IMO checksums. MMSI is a tracking identity, not a verified
registry allocation or permanent physical-vessel identity. Missing/invalid optional
AIS fields and sentinels become unavailable. SOG is converted from knots to **m/s**;
COG and true heading remain separate degrees. AIS's maximum encoded 102.2 knots can
mean that speed or higher. ETA preserves **UTC month-day/time without a year**;
no year, destination, vessel name or route is invented. Names fall back to MMSI.

Reusable ship symbols prefer true heading, then course; an unoriented circle means
neither is known. Selection is yellow; stale positions are orange. The existing
Inspector shows available vessel fields, observation time, units, source and
freshness. Local name/MMSI, type, speed and navigation-status filters report actual
visible/retained counts; unknown values are excluded when that filter is active.
Real positions become stale at five minutes and disappear after 30 minutes, while
retained source/Inspector states explain errors or expiry. Fixed demo positions
remain visible and explicitly historical. Aircraft and satellite controls coexist.

History retains up to **500 identities × 60 observations, two hours**, lazily pruned
on ingestion/read. It is in memory and is lost on restart. Duplicate times collapse
to a deterministic record, delayed observations sort chronologically and never move
the latest marker backwards. Selected trails connect retained historical samples,
not predicted routes. Lines break at antimeridian crossings, gaps over ten minutes
or implied speeds over 100 m/s; source coordinates are not rewritten. A gap may
also reflect missing coverage or insufficient retained samples. Disabling, hiding
selection by filters, changing selection or leaving the visible globe clears the
trail. All marker/trail resources, clocks and requests clean up on disable/unmount;
hidden tabs pause age work and abort browser requests. Cancellation cannot guarantee
that an already accepted bounded server request stops immediately. AIS is incomplete,
self-reported and unsuitable for navigation or safety decisions.

