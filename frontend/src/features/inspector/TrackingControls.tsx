import { useTimeline } from '../timeline/useTimeline'
import { useDataMode } from '../intelligence/DataModeContext'
import { useTracking } from '../globe/TrackingContext'
import type { IntelligenceObject } from '../intelligence/api'
export function TrackingControls({
  kind,
  object,
  identity,
  disabled = false,
}: {
  kind: 'aircraft' | 'satellite'
  object: IntelligenceObject
  identity: string
  disabled?: boolean
}) {
  const tracking = useTracking()
  const historical = useTimeline()?.clock.mode === 'historical'
  const offline = useDataMode()?.mode === 'offline'
  if (!tracking) return null
  const following =
    tracking.target?.kind === kind && tracking.target.key === identity
  const behind =
    object.heading !== null &&
    (object.speed ?? 0) > 10 &&
    !object.aircraft?.on_ground
  return (
    <div className="tracking-controls">
      <button
        className="button secondary"
        disabled={(disabled || historical || offline) && !following}
        onClick={() =>
          following
            ? tracking.stop()
            : tracking.start({ kind, key: identity, perspective: 'above' })
        }
      >
        {following ? 'Stop following' : 'Follow'}
      </button>
      {following && (
        <>
          <label>
            Perspective{' '}
            <select
              aria-label="Tracking perspective"
              value={tracking.target!.perspective}
              onChange={(e) =>
                tracking.start({
                  kind,
                  key: identity,
                  perspective: e.target.value as 'above' | 'behind',
                })
              }
            >
              <option value="above">From above</option>
              <option value="behind" disabled={kind === 'aircraft' && !behind}>
                {kind === 'satellite' ? 'Orbital view' : 'Behind ground track'}
              </option>
            </select>
          </label>
          <button className="text-button" onClick={tracking.home}>
            Return to overview
          </button>
        </>
      )}
      {tracking.message && <p role="status">{tracking.message}</p>}
    </div>
  )
}
