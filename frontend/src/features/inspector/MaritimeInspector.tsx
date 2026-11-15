import { useMaritime } from '../intelligence/useMaritime'
import {
  navigationStatus,
  vesselStale,
  vesselType,
} from '../intelligence/maritime'

export function MaritimeInspector() {
  const data = useMaritime()
  if (!data?.selected) return null
  const obj = data.selection,
    m = obj?.maritime
  if (!obj || !m)
    return (
      <div className="inspector-content">
        <p role="status">
          Vessel no longer available or its position expired. History is in
          memory only.
        </p>
      </div>
    )
  const number = (value: number | null, unit: string) =>
    value === null ? 'Not available' : `${value.toFixed(1)} ${unit}`
  const rows = {
    'Vessel name': m.vessel_name ?? 'Not available',
    MMSI: m.mmsi,
    IMO: m.imo ?? 'Not available',
    Callsign: m.callsign ?? 'Not available',
    'Vessel type': vesselType(m.vessel_type),
    Position: `${obj.latitude.toFixed(5)}°, ${obj.longitude.toFixed(5)}°`,
    'Speed over ground': number(obj.speed, 'm/s'),
    'Course over ground': number(m.course_deg, '°'),
    'True heading': number(m.true_heading_deg, '°'),
    'Navigation status': navigationStatus(m.navigation_status),
    Destination: m.destination ?? 'Not available',
    'ETA (UTC month-day; year unavailable)': m.eta_utc ?? 'Not available',
    'Observation time (UTC)': obj.observed_at,
    Source: data.snapshot?.source.demo
      ? 'DEMO — synthetic observations, never live AIS'
      : data.snapshot?.source.id === 'aisstream'
        ? 'AISStream.io'
        : 'AISHub contributors',
    Freshness: data.snapshot?.source.demo
      ? 'Historical synthetic demonstration'
      : data.error ||
          vesselStale(obj, data.now) ||
          data.snapshot?.stale ||
          data.snapshot?.source.status === 'error'
        ? 'Stale or unavailable source; position held at observation'
        : 'Recent AIS observation; may be delayed or inaccurate',
  }
  return (
    <div className="inspector-content aircraft-details">
      <h3>{obj.name}</h3>
      <p role="status">
        {data.visible.some((v) => v.id === obj.id)
          ? 'Selected vessel'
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
      <label>
        <input
          type="checkbox"
          checked={data.showTrail}
          onChange={(e) => data.setShowTrail(e.target.checked)}
        />{' '}
        Historical vessel trail
      </label>
      <p>
        {data.snapshot?.source.demo
          ? 'Synthetic demo trail'
          : 'Observed historical positions'}
        : {data.trail?.points.length ?? 0} retained samples. Lines connect
        samples, not a verified route. Gaps, implausible jumps and antimeridian
        crossings break the line.
      </p>
      {data.trailLoading && <p role="status">Loading vessel history...</p>}
      {data.showTrail && data.trail && data.trail.points.length < 2 && (
        <p>Not enough retained observations for a trail.</p>
      )}
      {data.showTrail && data.trailError && (
        <p role="status">{data.trailError}</p>
      )}
      <p>
        MMSI is a tracking identity, not a guarantee of one physical vessel over
        time. AIS information may be incomplete or incorrect. Not for
        navigation.
      </p>
      {!data.snapshot?.source.demo && (
        <a
          href={
            data.snapshot?.source.id === 'aisstream'
              ? 'https://aisstream.io'
              : 'https://www.aishub.net'
          }
          target="_blank"
          rel="noreferrer"
        >
          Data:{' '}
          {data.snapshot?.source.id === 'aisstream'
            ? 'AISStream.io'
            : 'AISHub contributors'}
        </a>
      )}
    </div>
  )
}
