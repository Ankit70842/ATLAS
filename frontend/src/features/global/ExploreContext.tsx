import { useMemo } from 'react'
import { useTracking } from '../globe/TrackingContext'
import { useSatellites } from '../intelligence/useSatellites'
import { useSeismic } from '../intelligence/useSeismic'
import { useAircraft } from '../intelligence/useAircraft'
import { useDataMode } from '../intelligence/DataModeContext'
import { useInvestigation } from '../search/useInvestigation'
import type { Result } from '../search/investigation'
import { useGlobalLayers } from './GlobalContext'
import { globalNames } from './model'
import { nearby } from './explore'
import { distanceKm } from './explore'

export function ExploreContext({
  onResult,
}: {
  onResult?: (row: Result) => void
}) {
  const global = useGlobalLayers(),
    aircraft = useAircraft(),
    tracking = useTracking(),
    mode = useDataMode()?.mode
  const investigation = useInvestigation()
  const satellites = useSatellites(),
    seismic = useSeismic()
  const context = global?.context
  const references = useMemo(
    () =>
      context
        ? nearby(
            [
              ...(global?.catalog ?? []),
              ...(mode === 'demo'
                ? []
                : (global?.snapshots.hazards?.items ?? [])),
            ],
            context,
          )
        : [],
    [context, global?.catalog, global?.snapshots, mode],
  )
  const observations = useMemo(
    () => (context ? nearby(investigation.rows, context, 200, 12) : []),
    [context, investigation.rows],
  )
  if (!global || !context) return null
  return (
    <section
      className="inspector-content nearby-context"
      aria-label="Nearby intelligence"
    >
      <h3>Near {context.name}</h3>
      <p>
        Within 200 km · local catalogs and already-loaded records. No automatic
        provider request.
      </p>
      <button
        className="button secondary"
        onClick={() => {
          tracking?.stop('Returned to regional overview.')
          aircraft?.select(null)
          satellites?.select(null)
          seismic?.select(null)
          global.returnToRegion()
        }}
      >
        Return to regional overview
      </button>
      {tracking?.target && (
        <p>
          Following {tracking.target.kind}. Reference inspection preserves
          follow; return to region explicitly exits it.
        </p>
      )}
      <details open={!global.selection && !aircraft?.selected}>
        <summary>
          {references.length} nearby infrastructure / camera / hazard records
          (up to 20)
        </summary>
        <ul className="global-results">
          {references.map(({ item, distance }) => (
            <li key={item.id}>
              <button
                className="text-button"
                onClick={() => global.locate(item)}
              >
                {item.name}
              </button>
              <small>
                {globalNames[item.kind]} · {distance.toFixed(1)} km
                {item.kind === 'hazards' ? ' (approximate)' : ''} ·{' '}
                {item.observed_at ?? 'Static reference'}
              </small>
            </li>
          ))}
        </ul>
        {!references.length && (
          <p>
            No sourced nearby references available. Unlocated camera links are
            excluded from distance queries.
          </p>
        )}
      </details>
      <details open={!global.selection && !aircraft?.selected}>
        <summary>
          {observations.length} nearby available intelligence records (up to 12)
        </summary>
        <ul className="global-results">
          {observations.map(({ item, distance }) => (
            <li key={item.id}>
              <button className="text-button" onClick={() => onResult?.(item)}>
                {item.label}
              </button>
              <small>
                {item.demo ? 'DEMO synthetic · ' : ''}
                {item.category} · {distance.toFixed(1)} km · {item.timeKind}:{' '}
                {item.timestamp} · {item.freshness}
              </small>
            </li>
          ))}
        </ul>
        {!observations.length && (
          <p>
            No matching loaded observations. Coverage can be absent or delayed;
            this does not mean no activity.
          </p>
        )}
      </details>
      <details>
        <summary>Nearby reported events (cached; approximate)</summary>
        <ul className="global-results">
          {global.news?.filtered
            .filter(
              (e) =>
                e.location &&
                e.geo_precision !== 'country centroid' &&
                distanceKm(e.location, context) <= 200,
            )
            .slice(0, 12)
            .map((e) => (
              <li key={e.id}>
                <button
                  className="text-button"
                  onClick={() => global.openEvent?.(e, true)}
                >
                  {e.title}
                </button>
                <small>
                  {e.provider} · {e.geo_precision} · publication:{' '}
                  {e.published_at ?? 'unknown'} · discovered:{' '}
                  {e.discovered_at ?? 'unknown'}
                </small>
              </li>
            ))}
        </ul>
        <p>
          Only source-associated locations within 200 km. Country centroids and
          unlocated mentions are excluded. Enable World events to load reports;
          opening this panel makes no request.
        </p>
      </details>
      <details>
        <summary>Aircraft coverage in this region</summary>
        <p>
          The current aircraft box stays pinned independently of this panel. Use
          Refresh Region explicitly after the camera settles; existing cooldown
          and quota apply.
        </p>
        <button
          className="button secondary"
          disabled={
            !aircraft?.enabled ||
            !aircraft.candidate ||
            aircraft.loading ||
            !!tracking?.target ||
            mode !== 'live'
          }
          onClick={() => void aircraft?.refreshRegion()}
        >
          Refresh aircraft region
        </button>
        <p>
          Source: {aircraft?.snapshot?.source.id ?? 'not loaded'} ·{' '}
          {aircraft?.snapshot?.source.status ?? 'coverage unavailable'}. Last
          success: {aircraft?.snapshot?.last_success_at ?? 'none'}.
        </p>
      </details>
    </section>
  )
}
