import { useTimeline } from '../timeline/useTimeline'
import type { IntelligenceObject } from './api'
import { useMaritime } from './useMaritime'
import { maritimeFilterError, navigationStatus, vesselType } from './maritime'

export function MaritimeControls({
  onLocate,
}: {
  onLocate?: (obj: IntelligenceObject) => void
}) {
  const historical = useTimeline()?.clock.mode === 'historical'
  const data = useMaritime()
  if (!data) return null
  const types = [
    ...new Set(
      data.total.flatMap((obj) =>
        obj.maritime?.vessel_type == null ? [] : [obj.maritime.vessel_type],
      ),
    ),
  ].sort((a, b) => a - b)
  const statuses = [
    ...new Set(
      data.total.flatMap((obj) =>
        obj.maritime?.navigation_status == null
          ? []
          : [obj.maritime.navigation_status],
      ),
    ),
  ].sort((a, b) => a - b)
  const lastObservation = data.total.reduce(
    (last, obj) => (obj.observed_at > last ? obj.observed_at : last),
    '',
  )
  const change = (key: keyof typeof data.filters, value: string) =>
    data.setFilters({ ...data.filters, [key]: value })
  return (
    <section className="notice aircraft-controls" aria-label="Maritime layer">
      <h3>Maritime vessels</h3>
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
          checked={data.enabled}
          onChange={(e) => data.toggle(e.target.checked)}
        />{' '}
        Show maritime layer
      </label>
      <p>
        Live mode loads configured sources automatically. AISStream follows a
        bounded camera region; AISHub retains its configured region. Positions
        are retained observations, never extrapolated.
      </p>
      <div role="status">
        {data.loading
          ? 'Loading vessel observations…'
          : data.error ||
            (data.snapshot
              ? data.snapshot.source.demo
                ? 'DEMO — synthetic vessels and historical trails, never live AIS.'
                : data.snapshot.source.status === 'unconfigured'
                  ? 'No maritime provider configured.'
                  : `${data.snapshot.source.id === 'aisstream' ? 'AISStream' : 'AISHub'} — delayed or incomplete observed AIS positions.`
              : 'Maritime source status unchecked.')}
        {data.snapshot?.source.status === 'not_refreshed' && (
          <p>No vessel observations fetched. Use Refresh vessels.</p>
        )}
        {data.snapshot?.source.status === 'error' && (
          <p>
            Provider{' '}
            {data.snapshot.source.error === 'rate_limit'
              ? 'rate limited'
              : data.snapshot.source.error === 'daily_quota'
                ? 'daily quota reached'
                : 'unavailable'}{' '}
            ({data.snapshot.source.error}). Retaining previous observations.
          </p>
        )}
        {data.snapshot?.source.coverage && (
          <p>{data.snapshot.source.coverage}</p>
        )}
        {lastObservation && (
          <p>Last successful observation (UTC): {lastObservation}</p>
        )}
        {data.snapshot?.last_success_at && (
          <p>Last ingestion (UTC): {data.snapshot.last_success_at}</p>
        )}
        {data.snapshot?.stale && <p>Stale ingestion snapshot.</p>}
        <p>
          {data.visible.length} visible / {data.total.length} retained vessels
        </p>
        {data.snapshot?.source.rejected_records ? (
          <p>
            {data.snapshot.source.rejected_records} malformed records rejected.
          </p>
        ) : null}
        {data.enabled && data.snapshot && data.total.length === 0 && (
          <p>No recent vessel observations in this snapshot.</p>
        )}
      </div>
      <button
        className="button secondary"
        disabled={historical || !data.enabled || data.loading}
        onClick={() => {
          if (data.enabled && !data.loading) void data.load()
        }}
      >
        Check maritime status
      </button>
      <button
        className="button secondary"
        disabled={historical || !data.enabled || data.loading}
        onClick={() => {
          if (data.enabled && !data.loading) void data.load(true)
        }}
      >
        Refresh vessels
      </button>
      <fieldset disabled={!data.enabled}>
        <legend>Maritime filters (local)</legend>
        <label>
          Vessel name or MMSI
          <input
            value={data.filters.query}
            maxLength={200}
            onChange={(e) => change('query', e.target.value)}
          />
        </label>
        <label>
          Vessel type
          <select
            aria-label="Vessel type"
            value={data.filters.type}
            onChange={(e) => change('type', e.target.value)}
          >
            <option value="all">All (including unknown)</option>
            {types.map((type) => (
              <option key={type} value={type}>
                {vesselType(type)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Minimum vessel speed (m/s)
          <input
            type="number"
            min="0"
            max="100"
            step="any"
            value={data.filters.minimum}
            onChange={(e) => change('minimum', e.target.value)}
          />
        </label>
        <label>
          Maximum vessel speed (m/s)
          <input
            type="number"
            min="0"
            max="100"
            step="any"
            value={data.filters.maximum}
            onChange={(e) => change('maximum', e.target.value)}
          />
        </label>
        <label>
          Navigation status
          <select
            aria-label="Navigation status"
            value={data.filters.status}
            onChange={(e) => change('status', e.target.value)}
          >
            <option value="all">All (including unknown)</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {navigationStatus(status)}
              </option>
            ))}
          </select>
        </label>
        <p>Unknown values are excluded when their filter is active.</p>
        {maritimeFilterError(data.filters) && (
          <p role="alert">{maritimeFilterError(data.filters)}</p>
        )}
        <label>
          <input
            type="checkbox"
            checked={data.showTrail}
            onChange={(e) => data.setShowTrail(e.target.checked)}
          />{' '}
          Historical vessel trail (selected)
        </label>
      </fieldset>
      <p>
        Positions older than five minutes are stale; real markers expire after
        30 minutes. Synthetic demo observations remain visible and labelled
        historical.
      </p>
      <p>
        Trails retain up to 60 observations over two hours in memory. Breaks
        indicate antimeridian crossings, gaps over ten minutes or implausible
        jumps. No predicted routes.
      </p>
      {data.trailLoading && <p role="status">Loading vessel history...</p>}
      {data.showTrail && data.trailError && (
        <p role="status">{data.trailError}</p>
      )}
      <ul aria-label="Visible vessels">
        {data.visible.slice(0, 50).map((obj) => (
          <li key={obj.id}>
            <button
              className="text-button"
              onClick={() => {
                data.select(obj.id)
                onLocate?.(obj)
              }}
            >
              Inspect {obj.name}
            </button>
          </li>
        ))}
      </ul>
      {data.visible.length > 50 && (
        <p>First 50 listed; refine search or select any globe marker.</p>
      )}
      {data.snapshot?.source.id === 'aishub' && (
        <a href="https://www.aishub.net" target="_blank" rel="noreferrer">
          Data: AISHub contributors
        </a>
      )}
    </section>
  )
}
