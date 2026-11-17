import { useTimeline } from '../timeline/useTimeline'
import { useAircraft } from './useAircraft'
import { aircraftKey, filterError } from './aircraft'
import type { IntelligenceObject } from './api'

export function AircraftControls({
  onLocate,
}: {
  onLocate?: (obj: IntelligenceObject) => void
}) {
  const historical = useTimeline()?.clock.mode === 'historical'
  const data = useAircraft()
  if (!data) return null
  const {
    enabled,
    toggle,
    snapshot,
    loading,
    error,
    load,
    filters,
    setFilters,
    visible,
    total,
  } = data
  return (
    <section className="notice aircraft-controls" aria-label="Aircraft layer">
      <h3>Aircraft</h3>
      {historical && (
        <p>
          Historical timeline active. Source refresh is available in
          Live/current mode. Empty results indicate unavailable samples or
          active local filters.
        </p>
      )}
      <label>
        <input
          type="checkbox"
          role="switch"
          checked={enabled}
          onChange={(e) => toggle(e.target.checked)}
        />{' '}
        Show aircraft layer
      </label>
      <p>
        Live mode initially loads the Home region. Use Refresh Region in the
        layer summary after navigation to query the camera region. Observations
        refresh every four minutes in the chosen region, including during
        follow. Coverage is regional and incomplete.
      </p>
      <div role="status" aria-live="polite">
        {loading
          ? 'Loading aircraft...'
          : error ||
            (snapshot
              ? snapshot.source.status === 'unconfigured'
                ? 'No provider configured.'
                : snapshot.source.demo
                  ? 'DEMO — synthetic aircraft, never live.'
                  : `${snapshot.source.id === 'adsblol' ? 'adsb.lol' : 'OpenSky Network'} — delayed/incomplete observations.`
              : 'Source status not checked.')}
        {snapshot?.source.status === 'error' && (
          <p>
            Provider error: {snapshot.source.error}. Retaining previous
            snapshot.
          </p>
        )}
        {snapshot?.source.status === 'not_refreshed' && (
          <p>Not refreshed. No observations fetched.</p>
        )}
        {snapshot?.source.coverage && <p>{snapshot.source.coverage}</p>}
        {snapshot?.last_success_at && (
          <p>Last successful refresh: {snapshot.last_success_at}</p>
        )}
        {snapshot &&
          (snapshot.stale ||
            (snapshot.expires_at &&
              data.now >= Date.parse(snapshot.expires_at))) && (
            <p>Stale snapshot</p>
          )}
        <p>
          {visible.length} visible / {total.length} retained aircraft
        </p>
        {enabled && snapshot && total.length === 0 && (
          <p>No aircraft observations in this snapshot.</p>
        )}
      </div>
      <button
        className="button secondary"
        disabled={historical || !enabled || loading}
        onClick={() => {
          if (enabled && !loading) void load()
        }}
      >
        Check aircraft status
      </button>
      <button
        className="button secondary"
        disabled={historical || !enabled || loading}
        onClick={() => {
          if (enabled && !loading) void load(true)
        }}
      >
        Refresh aircraft
      </button>
      <fieldset disabled={!enabled}>
        <legend>Aircraft filters (local)</legend>
        <label>
          Callsign
          <input
            value={filters.callsign}
            maxLength={16}
            onChange={(e) =>
              setFilters({ ...filters, callsign: e.target.value })
            }
          />
        </label>
        <label>
          Minimum altitude (m)
          <input
            type="number"
            min="-1000"
            max="100000"
            value={filters.minimum}
            onChange={(e) =>
              setFilters({ ...filters, minimum: e.target.value })
            }
          />
        </label>
        <label>
          Maximum altitude (m)
          <input
            type="number"
            min="-1000"
            max="100000"
            value={filters.maximum}
            onChange={(e) =>
              setFilters({ ...filters, maximum: e.target.value })
            }
          />
        </label>
        <label>
          Flight status
          <select
            aria-label="Flight status"
            value={filters.ground}
            onChange={(e) => setFilters({ ...filters, ground: e.target.value })}
          >
            <option value="all">All (including unknown)</option>
            <option value="airborne">Airborne</option>
            <option value="ground">On ground</option>
          </select>
        </label>
        <p>
          Unknown altitude/status is excluded when that filter is active.
          Altitude uses geometric, then barometric metres.
        </p>
        {filterError(filters) && <p role="alert">{filterError(filters)}</p>}
      </fieldset>
      <p>
        Observations older than 60 seconds are stale; live markers expire after
        five minutes. Fixed demo observations remain visible and stale.
      </p>
      <ul aria-label="Visible aircraft">
        {visible.slice(0, 30).map((obj) => (
          <li key={aircraftKey(obj)}>
            <button
              className="text-button"
              onClick={() => {
                data.select(aircraftKey(obj))
                onLocate?.(obj)
              }}
            >
              Inspect {obj.name}
            </button>
          </li>
        ))}
      </ul>
      {visible.length > 30 && (
        <p>First 30 listed; all visible markers remain selectable on Earth.</p>
      )}
      {snapshot?.source.id === 'opensky' && (
        <a href="https://opensky-network.org/" target="_blank" rel="noreferrer">
          Data: The OpenSky Network
        </a>
      )}
    </section>
  )
}
