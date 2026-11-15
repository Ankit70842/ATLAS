import { useTimeline } from '../timeline/useTimeline'
import { useSeismic } from './useSeismic'
import { seismicFilterError, type SeismicEvent } from './seismic'
export function SeismicControls({
  onLocate,
}: {
  onLocate?: (event: SeismicEvent) => void
}) {
  const historical = useTimeline()?.clock.mode === 'historical'
  const data = useSeismic()
  if (!data) return null
  const fields = [
    ['minMagnitude', 'Minimum magnitude'],
    ['maxMagnitude', 'Maximum magnitude'],
    ['minDepth', 'Minimum depth (km)'],
    ['maxDepth', 'Maximum depth (km)'],
    ['south', 'South latitude'],
    ['north', 'North latitude'],
    ['west', 'West longitude'],
    ['east', 'East longitude'],
  ] as const
  return (
    <section className="notice aircraft-controls" aria-label="Earthquake layer">
      <h3>Earthquakes</h3>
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
        Show earthquake layer
      </label>
      <p>
        Timestamped catalog events. Live mode loads and refreshes automatically;
        camera movement does not request earthquake data. Not an emergency
        warning system.
      </p>
      <label>
        Earthquake time window
        <select
          aria-label="Earthquake time window"
          disabled={historical}
          value={data.days}
          onChange={(e) => data.setDays(Number(e.target.value))}
        >
          <option value={1}>Past 24 hours</option>
          <option value={7}>Past 7 days</option>
          <option value={30}>Past 30 days</option>
        </select>
      </label>
      <p role="status">
        {data.loading
          ? 'Loading earthquakes…'
          : data.error ||
            data.snapshot?.source.error ||
            (data.snapshot?.source.demo
              ? 'DEMO — synthetic earthquakes, never real events.'
              : data.snapshot?.source.status === 'ready'
                ? 'U.S. Geological Survey earthquake catalog.'
                : data.snapshot?.source.status === 'unconfigured'
                  ? 'No seismic provider configured.'
                  : 'No earthquake data retrieved. Use Refresh earthquakes.')}
      </p>
      <p>
        {data.visible.length} visible / {data.total.length} retained events ·
        {historical
          ? 'selected timeline occurrence window'
          : `active ${data.days}-day window`}
      </p>
      {data.snapshot && (
        <>
          <p>
            Occurrence window (UTC):{' '}
            {data.snapshot.window_start ?? 'Unavailable'} →{' '}
            {data.snapshot.window_end ?? 'Unavailable'}
          </p>
          <p>
            Last successful retrieval (UTC):{' '}
            {data.snapshot.last_success_at ?? 'Not retrieved'}
          </p>
          <p>
            Provider generated (UTC):{' '}
            {data.snapshot.generated_at ?? 'Unavailable'}
          </p>
          {data.snapshot.demo_clock && (
            <p>DEMO fixed occurrence clock: {data.snapshot.demo_clock}</p>
          )}
          {data.stale && (
            <p role="status">
              Stale catalog snapshot; events may have been revised or removed.
            </p>
          )}
          {data.snapshot.truncated && (
            <p>
              Result cap reached: latest 1000 returned records only. Coverage is
              incomplete.
            </p>
          )}
          {data.snapshot.source.rejected_records > 0 && (
            <p>
              {data.snapshot.source.rejected_records} malformed records
              rejected.
            </p>
          )}
        </>
      )}
      <button
        type="button"
        disabled={historical || !data.enabled || data.loading}
        onClick={() => void data.load(true)}
      >
        Refresh earthquakes
      </button>
      <fieldset disabled={!data.enabled}>
        <legend>Earthquake filters (local)</legend>
        <label>
          Place or event ID
          <input
            value={data.filters.search}
            maxLength={200}
            onChange={(e) =>
              data.setFilters({ ...data.filters, search: e.target.value })
            }
          />
        </label>
        {fields.map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              type="number"
              step="any"
              value={data.filters[key]}
              onChange={(e) =>
                data.setFilters({ ...data.filters, [key]: e.target.value })
              }
            />
          </label>
        ))}
        <p>
          Blank bounds cover all returned events. West greater than east crosses
          180°. Missing values are excluded by active numeric filters.
        </p>
      </fieldset>
      {seismicFilterError(data.filters) && (
        <p role="alert">{seismicFilterError(data.filters)}</p>
      )}
      <p>
        Marker diameter: 6 + 2 × magnitude pixels, clamped to 6–24 px; unknown 7
        px. Blue &lt;3, amber 3–4.9, red ≥5, gray unknown. Yellow selection.
        Symbols do not show physical impact area; magnitude types may differ.
      </p>
      <p>
        Clusters: cyan count symbols group nearby screen positions above 80 km
        camera height. Counts exclude the separately highlighted selected event;
        no summed magnitude. Click to zoom; below 80 km events show
        individually.
      </p>
      <ul aria-label="Visible earthquakes">
        {data.visible.slice(0, 50).map((event) => (
          <li key={event.id}>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                data.select(event.id)
                onLocate?.(event)
              }}
            >
              Inspect {event.id} · {event.place ?? 'Place unavailable'}
            </button>
          </li>
        ))}
      </ul>
      {data.visible.length > 50 && (
        <p>
          First 50 listed; refine search or pick an individual globe marker.
        </p>
      )}
      <a href="https://earthquake.usgs.gov/">
        Earthquake data: U.S. Geological Survey
      </a>
    </section>
  )
}
