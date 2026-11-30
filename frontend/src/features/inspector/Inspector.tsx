import { SaveObject } from '../library/SaveObject'
import { useEffect } from 'react'
import { useGlobalLayers } from '../global/GlobalContext'
import { GlobalDetails } from '../global/GlobalPanel'
import { EventDetails } from '../events/EventDetails'
import { ExploreContext } from '../global/ExploreContext'
import type { Result } from '../search/investigation'
import { TrackingControls } from './TrackingControls'
import { useTimeline } from '../timeline/useTimeline'
import { SeismicInspector } from './SeismicInspector'
import { useSeismic } from '../intelligence/useSeismic'
import { WeatherInspector } from './WeatherInspector'
import { useWeather } from '../intelligence/useWeather'
import { SatelliteInspector } from './SatelliteInspector'
import { useSatellites } from '../intelligence/useSatellites'
import { Icon } from '../../components/Icon'
import { IconButton, StateMessage } from '../../components/ui'
import { useAircraft } from '../intelligence/useAircraft'
import { aircraftKey, observationStale } from '../intelligence/aircraft'

export type InspectorState =
  { kind: 'empty' } | { kind: 'loading' } | { kind: 'error'; message: string }

function InspectorDetails({
  state = { kind: 'empty' },
}: {
  state?: InspectorState
}) {
  const historical = useTimeline()?.clock.mode === 'historical'
  const seismic = useSeismic()
  const weather = useWeather()
  const data = useAircraft()
  const satellites = useSatellites()
  if (seismic?.selected) return <SeismicInspector />
  if (satellites?.selected) return <SatelliteInspector />
  if (data?.selected) {
    const obj = data.selection
    if (!obj)
      return (
        <div className="inspector-content">
          <p role="status">
            Aircraft no longer present or its observation expired. Select
            another marker.
          </p>
        </div>
      )
    const details = obj.aircraft
    const value = (number: number | null | undefined, unit: string) =>
      number == null
        ? 'Not available'
        : `${number.toLocaleString(undefined, { maximumFractionDigits: 1 })} ${unit}`
    const rows = {
      Identifier: obj.id,
      Callsign: details?.callsign ?? 'Not available',
      Registration: details?.registration ?? 'Not available',
      'Aircraft type': details?.aircraft_type ?? 'Not available',
      'Origin country (ICAO allocation)':
        details?.origin_country ?? 'Not available',
      Position: `${obj.latitude.toFixed(4)}°, ${obj.longitude.toFixed(4)}°`,
      'Geometric altitude': value(details?.geometric_altitude_m, 'm'),
      'Barometric altitude': value(details?.barometric_altitude_m, 'm'),
      'Ground speed': value(obj.speed, 'm/s'),
      'True track': value(obj.heading, '°'),
      'Vertical rate': value(details?.vertical_rate_mps, 'm/s'),
      'On ground':
        details?.on_ground == null
          ? 'Not available'
          : details.on_ground
            ? 'Yes'
            : 'No',
      'Position observation (UTC)': obj.observed_at,
      'Observation age': data.snapshot?.source.demo
        ? 'Synthetic timestamp'
        : `${Math.max(0, Math.round((data.now - Date.parse(obj.observed_at)) / 1000))} seconds`,
      Source: data.snapshot?.source.demo
        ? 'DEMO — synthetic fixture, never live'
        : obj.source === 'adsblol'
          ? 'adsb.lol contributors - ODbL 1.0'
          : 'The OpenSky Network',
      Freshness: historical
        ? 'Saved/retained historical observation; not current live data'
        : observationStale(obj, data.now) ||
            data.snapshot?.stale ||
            data.snapshot?.source.status === 'error'
          ? 'Stale observation'
          : 'Recent observation (may be delayed)',
    }
    return (
      <div className="inspector-content aircraft-details">
        <h3>{obj.name}</h3>
        <SaveObject object={obj} />
        <TrackingControls
          kind="aircraft"
          object={obj}
          identity={data.selected}
          disabled={
            (data.now - Date.parse(obj.observed_at) > 300000 &&
              !data.snapshot?.source.demo) ||
            !!data.error ||
            data.snapshot?.source.status === 'error'
          }
        />
        <label>
          <input
            type="checkbox"
            checked={data.showTrail}
            onChange={(e) => data.setShowTrail(e.target.checked)}
          />{' '}
          Recorded trail
        </label>
        {data.showTrail && (
          <p role="status">
            {data.trailError ||
              (data.trail.length < 2
                ? 'Fewer than two retained observations; no trail available.'
                : `${data.trail.length} retained source observations. Gaps are not inferred routes.`)}
          </p>
        )}
        <p role="status">
          {data.visible.some((item) => aircraftKey(item) === data.selected)
            ? 'Selected aircraft'
            : 'Hidden by current filters'}
        </p>
        <p className="inspector-source">Aircraft / {rows.Source}</p>
        <dl className="metadata">
          {Object.entries(rows)
            .filter(([label]) =>
              [
                'Position',
                'Geometric altitude',
                'Ground speed',
                'True track',
                'Observation age',
                'Freshness',
              ].includes(label),
            )
            .filter(([, text]) => text !== 'Not available')
            .map(([label, text]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{text}</dd>
              </div>
            ))}
        </dl>
        <details>
          <summary>Identity, observations & provenance</summary>
          <dl className="metadata">
            {Object.entries(rows)
              .filter(
                ([label]) =>
                  ![
                    'Position',
                    'Geometric altitude',
                    'Ground speed',
                    'True track',
                    'Observation age',
                    'Freshness',
                  ].includes(label),
              )
              .filter(([, text]) => text !== 'Not available')
              .map(([label, text]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
          </dl>
          <p>
            Coverage may be incomplete or delayed. Inspector values are source
            observations. Markers interpolate for 650 ms between valid arrivals,
            then hold; no future positions are predicted.
          </p>
        </details>
        {!data.snapshot?.source.demo && (
          <a
            href={
              obj.source === 'adsblol'
                ? 'https://www.adsb.lol/docs/open-data/api'
                : 'https://opensky-network.org/'
            }
            target="_blank"
            rel="noreferrer"
          >
            Data:{' '}
            {obj.source === 'adsblol'
              ? 'adsb.lol contributors - ODbL 1.0'
              : 'The OpenSky Network'}
          </a>
        )}
      </div>
    )
  }
  if (weather?.inspectionLocation || (weather?.enabled && weather.location))
    return <WeatherInspector />
  return (
    <div className="inspector-content">
      {state.kind === 'loading' ? (
        <StateMessage title="Loading selection" variant="loading">
          Retrieving object details.
        </StateMessage>
      ) : state.kind === 'error' ? (
        <StateMessage title="Details unavailable" variant="error">
          {state.message}
        </StateMessage>
      ) : (
        <StateMessage icon="cursor" title="Nothing selected">
          Select an object in the global view to inspect its details here.
        </StateMessage>
      )}
    </div>
  )
}

export function InspectorContent({
  onResultSelect,
  state = { kind: 'empty' },
}: {
  state?: InspectorState
  onResultSelect?: (row: Result) => void
}) {
  const global = useGlobalLayers()
  const timeline = useTimeline()
  const aircraft = useAircraft()
  const satellites = useSatellites()
  const seismic = useSeismic()
  const weather = useWeather()
  const historical = timeline?.clock.mode === 'historical'
  const selected = seismic?.selected
    ? seismic.selection
    : satellites?.selected
      ? satellites.selection
      : aircraft?.selected
        ? aircraft.selection
        : null
  const hasSelection =
    seismic?.selected || satellites?.selected || aircraft?.selected
  const selectionKey =
    global?.news?.selected?.id ?? global?.selection?.id ?? selected?.id ?? ''
  useEffect(() => {
    for (const pane of document.querySelectorAll<HTMLElement>(
      '.inspector, .inspector-dialog .dialog-body',
    ))
      pane.scrollTop = 0
  }, [selectionKey])
  const obj = satellites?.selected ? satellites.selection : aircraft?.selection
  const record = timeline?.history?.observations.find(
    (v) =>
      v.object.source === obj?.source &&
      v.object.id === obj?.id &&
      v.object.observed_at === obj?.observed_at,
  )
  if (global?.news?.selected)
    return <EventDetails event={global.news.selected} />
  if (
    global?.context &&
    !hasSelection &&
    !global.selection &&
    !weather?.enabled
  )
    return <ExploreContext onResult={onResultSelect} />
  if (global?.selection)
    return (
      <>
        <GlobalDetails item={global.selection} />
        <button
          className="text-button reference-clear"
          onClick={() => global.select(null)}
        >
          Clear reference selection
        </button>
        <ExploreContext onResult={onResultSelect} />
      </>
    )
  return (
    <>
      <div className="inspector-content temporal-context">
        <p>
          {historical
            ? `Historical selected UTC: ${new Date(timeline.clock.at).toISOString()}`
            : 'Live/current mode'}
        </p>
        {historical && (
          <p>
            {timeline.history?.demo ? 'DEMO - synthetic data. ' : ''}
            {seismic?.selected
              ? 'Timestamped occurrence; latest catalog revision, not the catalog as known then.'
              : satellites?.selected
                ? 'SGP4 prediction, not an observation. Uncertainty rises after three days of element age.'
                : weather?.enabled && !hasSelection
                  ? 'Model-derived values only where timestamped data exists.'
                  : 'Retained observation; position held at original source time, never interpolated.'}
          </p>
        )}
        {historical && obj && (
          <p>
            Source: {obj.source}.{' '}
            {record?.ingested_at
              ? `Ingested UTC: ${record.ingested_at}`
              : 'Individual ingestion time unavailable.'}
          </p>
        )}
      </div>
      {historical && hasSelection && !selected ? (
        <div className="inspector-content">
          <p>
            {satellites?.selected && timeline.predictionPending ? (
              'Calculating satellite prediction at selected UTC.'
            ) : (
              <>
                Selected entity has no data at the selected time or is outside
                the occurrence window. Selection is retained; move the timeline
                to an available sample.
              </>
            )}
          </p>
        </div>
      ) : (
        <InspectorDetails state={state} />
      )}
      <ExploreContext onResult={onResultSelect} />
    </>
  )
}

export function Inspector({
  onClose,
  onResultSelect,
}: {
  onClose: () => void
  onResultSelect?: (row: Result) => void
}) {
  return (
    <aside className="inspector" aria-label="Object inspector">
      <header className="panel-heading">
        <h2>
          <Icon name="panel" /> Inspector
        </h2>
        <IconButton label="Close inspector" icon="close" onClick={onClose} />
      </header>
      <InspectorContent onResultSelect={onResultSelect} />
    </aside>
  )
}
