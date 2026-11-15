import { useSeismic } from '../intelligence/useSeismic'
import { safeSeismicLink } from '../intelligence/seismic'
export function SeismicInspector() {
  const data = useSeismic()
  if (!data?.selected) return null
  const event = data.selection
  if (!event)
    return (
      <div className="inspector-content aircraft-details">
        <p role="status">
          Selected earthquake was removed or is no longer in this occurrence
          window. Select another event.
        </p>
      </div>
    )
  const value = (value: unknown) =>
    value === null || value === undefined ? 'Not available' : String(value)
  const link = safeSeismicLink(event.detail_url)
  const rows = {
    ID: event.id,
    Magnitude:
      event.magnitude === null
        ? 'Not available'
        : `${event.magnitude} ${event.magnitude_type ?? '(type unavailable)'}`,
    Location: `${event.latitude.toFixed(4)}°, ${event.longitude.toFixed(4)}°`,
    Place: value(event.place),
    'Depth (km)': value(event.depth_km),
    'Occurrence (UTC)': event.occurred_at,
    'Provider revision (UTC)': event.updated_at,
    Source: data.snapshot?.source.demo
      ? 'DEMO — synthetic earthquakes, never real events'
      : 'U.S. Geological Survey',
    Status: value(event.status),
    'Tsunami flag':
      event.tsunami_flag === null
        ? 'Not available'
        : event.tsunami_flag === 1
          ? '1 — potential tsunami-related event; not confirmation of a tsunami'
          : '0 — not flagged; not a safety clearance',
    'Felt reports': value(event.felt_reports),
    Significance: value(event.significance),
    'Catalog freshness': data.stale
      ? 'Stale; revisions may be missing'
      : 'Recent retrieval; catalog may change',
  }
  return (
    <div className="inspector-content aircraft-details">
      <h3>Earthquake · {event.id}</h3>
      <p>
        {data.visible.some((e) => e.id === event.id)
          ? 'Selected earthquake'
          : 'Hidden by current filters'}
      </p>
      <dl className="metadata">
        {Object.entries(rows).map(([label, text]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      {link && (
        <a href={link} target="_blank" rel="noreferrer">
          Official USGS event details
        </a>
      )}
      <p>
        Signed depth is preserved. Magnitude is not an intensity or impact-area
        estimate. ATLAS is not an official warning service.
      </p>
      <a href="https://earthquake.usgs.gov/">Data: U.S. Geological Survey</a>
    </div>
  )
}
