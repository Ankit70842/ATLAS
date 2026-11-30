import { SaveObject } from '../library/SaveObject'
import { useTimeline } from '../timeline/useTimeline'
import { TrackingControls } from './TrackingControls'
import { useSatellites } from '../intelligence/useSatellites'

export function SatelliteInspector() {
  const timeline = useTimeline()
  const data = useSatellites()
  if (!data?.selected) return null
  const obj = data.selection
  const detail = obj?.satellite
  if (!obj || !detail)
    return (
      <div className="inspector-content">
        <p role="status">
          Satellite unavailable: elements invalid, expired or no longer in the
          catalog.
        </p>
      </div>
    )
  const rows = {
    'NORAD ID': detail.norad_id,
    Position: `${obj.latitude.toFixed(4)}°, ${obj.longitude.toFixed(4)}°`,
    'Calculated altitude': `${((obj.altitude ?? 0) / 1000).toFixed(2)} km (WGS84 ellipsoid)`,
    'Estimated inertial speed':
      obj.speed == null
        ? 'Not available'
        : `${(obj.speed / 1000).toFixed(3)} km/s`,
    Inclination: `${detail.inclination_deg.toFixed(4)}°`,
    Eccentricity: detail.eccentricity.toFixed(7),
    'Orbital period': `${detail.period_minutes.toFixed(2)} minutes`,
    'Element epoch (UTC)': detail.element_epoch,
    'Element age at prediction': `${(detail.element_age_seconds / 3600).toFixed(2)} hours`,
    'Propagation time (UTC)': detail.propagated_at,
    Category: detail.category ?? 'Not available',
    Source: detail.element_source,
    Prediction: data.snapshot?.source.demo
      ? 'DEMO — historical reference orbit, simulated UTC time; never live'
      : 'SGP4 calculated position, not observed telemetry',
    Freshness: timeline?.history?.archive
      ? 'Saved historical prediction; not observed telemetry or current data'
      : data.snapshot?.source.demo
        ? 'Historical elements; simulated clock, not current freshness'
        : data.positionStale
          ? 'Position update delayed/unavailable'
          : detail.element_stale ||
              data.snapshot?.stale ||
              data.snapshot?.source.status === 'error'
            ? 'Stale orbital elements; prediction accuracy reduced'
            : 'Recent elements; prediction accuracy not guaranteed',
  }
  return (
    <div className="inspector-content aircraft-details">
      <h3>{obj.name}</h3>
      <SaveObject object={obj} />
      <TrackingControls
        kind="satellite"
        object={obj}
        identity={obj.id}
        disabled={
          data.positionStale ||
          detail.element_stale ||
          !!data.error ||
          data.snapshot?.source.status === 'error' ||
          (!!data.trackError && !data.orbit)
        }
      />
      <label>
        <input
          type="checkbox"
          checked={data.showTrack}
          onChange={(e) => data.setShowTrack(e.target.checked)}
        />{' '}
        Predicted orbit and ground track
      </label>
      <p>
        Dashed surface path and altitude orbit are SGP4 predictions. Cyan is
        past prediction; magenta is future. Neither is observed telemetry.
      </p>
      <p role="status">
        {data.visible.some((item) => item.id === obj.id)
          ? 'Selected satellite'
          : 'Hidden by filters or unavailable position update'}
      </p>
      <dl className="metadata">
        {Object.entries(rows)
          .filter(([, text]) => text !== 'Not available')
          .map(([label, text]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
      </dl>
      <button
        className="button secondary"
        onClick={() => data.focus(obj)}
        disabled={data.positionStale}
      >
        Focus selected satellite
      </button>
      {data.trackError && data.showTrack && (
        <p role="status">{data.trackError}</p>
      )}
      <a href="https://celestrak.org/" target="_blank" rel="noreferrer">
        Orbital elements: CelesTrak / 18 SDS
      </a>
    </div>
  )
}
