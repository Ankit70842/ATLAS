import { useTimeline } from '../timeline/useTimeline'
import type { IntelligenceObject } from './api'
import { useSatellites } from './useSatellites'

export function SatelliteControls({
  onLocate,
}: {
  onLocate?: (obj: IntelligenceObject) => void
}) {
  const historical = useTimeline()?.clock.mode === 'historical'
  const data = useSatellites()
  if (!data) return null
  const categories = [
    ...new Set(
      data.total.flatMap((obj) =>
        obj.satellite?.category ? [obj.satellite.category] : [],
      ),
    ),
  ]
  return (
    <section className="notice aircraft-controls" aria-label="Satellite layer">
      <h3>Satellites</h3>
      {historical && (
        <p>
          Historical timeline active. Source refresh is available in
          Live/current mode. Empty results indicate unavailable samples or
          active local filters. Ground tracks remain available in Live/current
          mode.
        </p>
      )}
      <label>
        <input
          type="checkbox"
          role="switch"
          checked={data.enabled}
          onChange={(e) => data.toggle(e.target.checked)}
        />{' '}
        Show satellite layer
      </label>
      <p>
        Calculated SGP4 positions, not observed telemetry. Local propagation
        every 10 seconds while visible. Live mode retrieves orbital elements
        automatically, with downloads at least two hours apart.
      </p>
      <div role="status">
        {data.loading
          ? 'Calculating satellite positions…'
          : data.error ||
            (data.snapshot?.source.demo
              ? 'DEMO — historical reference orbit with simulated UTC time, never live.'
              : data.snapshot?.source.status === 'unconfigured'
                ? 'Satellite source unavailable. Configure the backend mode.'
                : 'CelesTrak orbital elements; positions are predictions.')}
        {data.snapshot?.source.status === 'error' && (
          <p>
            Source error: {data.snapshot.source.error}. Cached elements
            retained.
          </p>
        )}
        {data.snapshot?.source.coverage && (
          <p>{data.snapshot.source.coverage}</p>
        )}
        {data.snapshot?.last_success_at && !data.snapshot.source.demo && (
          <p>Last element retrieval (UTC): {data.snapshot.last_success_at}</p>
        )}
        {data.snapshot?.stale && <p>Stale element retrieval.</p>}
        {data.positionStale && (
          <p>
            Position update unavailable or delayed. Markers hidden until
            recalculated.
          </p>
        )}
        <p>
          {data.visible.length} visible / {data.total.length} calculated
          satellites
        </p>
        {data.snapshot?.source.rejected_records ? (
          <p>
            {data.snapshot.source.rejected_records} invalid element records
            rejected.
          </p>
        ) : null}
        {data.enabled && !data.loading && data.total.length === 0 && (
          <p>
            No valid satellite predictions. Refresh elements or check source
            configuration and age.
          </p>
        )}
      </div>
      <button
        className="button secondary"
        disabled={historical || !data.enabled || data.loading}
        onClick={() => {
          if (data.enabled && !data.loading) void data.load(true)
        }}
      >
        Refresh orbital elements
      </button>
      <fieldset disabled={!data.enabled}>
        <legend>Satellite filters (local)</legend>
        <label>
          Satellite name or NORAD ID
          <input
            value={data.query}
            maxLength={200}
            onChange={(e) => data.setQuery(e.target.value)}
          />
        </label>
        <label>
          Satellite category
          <select
            value={data.category}
            onChange={(e) => data.setCategory(e.target.value)}
          >
            <option value="all">All available categories</option>
            {categories.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            disabled={historical}
            checked={!historical && data.showTrack}
            onChange={(e) => data.setShowTrack(e.target.checked)}
          />{' '}
          Predicted ground track (selected satellite)
        </label>
      </fieldset>
      <p>
        Ground track: next 90 simulated/UTC minutes, 60-second samples;
        prediction only.
      </p>
      {data.trackError && data.showTrack && (
        <p role="status">{data.trackError}</p>
      )}
      <ul aria-label="Visible satellites">
        {data.visible.map((obj) => (
          <li key={obj.id}>
            <button
              className="text-button"
              onClick={() => {
                data.select(obj.id)
                data.focus(obj)
                onLocate?.(obj)
              }}
            >
              Inspect {obj.name}
            </button>
          </li>
        ))}
      </ul>
      <a href="https://celestrak.org/" target="_blank" rel="noreferrer">
        Orbital elements: CelesTrak / 18 SDS
      </a>
    </section>
  )
}
