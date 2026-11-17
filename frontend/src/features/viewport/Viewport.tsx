import { useSeismic } from '../intelligence/useSeismic'
import { useWeather } from '../intelligence/useWeather'
import { Icon } from '../../components/Icon'
import { StateMessage } from '../../components/ui'
import { GlobeViewer } from '../globe/GlobeViewer'
import type { Section } from '../navigation/Sidebar'
import type { Location } from '../search/locations'
import { useMaritime } from '../intelligence/useMaritime'
import { useSatellites } from '../intelligence/useSatellites'
import { useAircraft } from '../intelligence/useAircraft'
import type { Region } from '../search/investigation'

export function Viewport({
  ionRevision,
  terrainEnabled,
  imageryMode,
  onBasemap,
  section,
  onLayers,
  onSearch,
  reducedMotion,
  location,
  bookmarks,
  onSelectLocation,
  onRemoveBookmark,
  onAircraftSelect,
  region,
  regionFocus,
  selectingRegion,
  onRegion,
  onCancelRegion,
}: {
  ionRevision?: string
  terrainEnabled?: boolean
  onBasemap?: () => void
  imageryMode?: import('../globe/imageryConfig').ImageryMode
  section: Section
  onLayers: () => void
  onSearch: () => void
  reducedMotion: boolean
  location: Location | null
  bookmarks: Location[]
  onSelectLocation: (location: Location) => void
  onRemoveBookmark: (location: Location) => void
  onAircraftSelect?: () => void
  region?: Region | null
  regionFocus?: number
  selectingRegion?: boolean
  onRegion?: (region: Region) => void
  onCancelRegion?: () => void
}) {
  const seismic = useSeismic()
  const weather = useWeather()
  const aircraft = useAircraft()
  const satellites = useSatellites()
  const maritime = useMaritime()
  const aircraftLabel = aircraft?.enabled
    ? aircraft.snapshot?.source.demo
      ? `DEMO · ${aircraft.visible.length} aircraft`
      : aircraft.snapshot?.source.id === 'opensky' ||
          aircraft.snapshot?.source.id === 'adsblol'
        ? `${aircraft.snapshot.source.id} - ${aircraft.visible.length} regional aircraft`
        : 'Aircraft source unchecked'
    : (seismic?.feedLabel ?? weather?.feedLabel ?? '3D Earth - no live feeds')
  return (
    <section className="viewport" aria-label="Visualization viewport">
      <header className="viewport-heading">
        <div>
          <p className="eyebrow">WORKSPACE / OVERVIEW</p>
          <h1>{section}</h1>
        </div>
        <span className="view-mode">
          <span className="small-dot" />
          {section === 'Global View'
            ? `${aircraftLabel}${satellites?.enabled ? ` / ${satellites.snapshot?.source.demo ? 'DEMO' : 'Predicted'} satellites: ${satellites.visible.length}` : ''}${maritime?.enabled ? ` / ${maritime.snapshot?.source.demo ? 'DEMO' : 'Observed'} vessels: ${maritime.visible.length}` : ''}`
            : 'Not connected'}
        </span>
      </header>
      <div
        className="viewport-stage globe-stage"
        hidden={section !== 'Global View' && section !== 'Timeline'}
        style={{
          display:
            section === 'Global View' || section === 'Timeline'
              ? undefined
              : 'none',
        }}
      >
        <GlobeViewer
          ionRevision={ionRevision}
          terrainEnabled={terrainEnabled}
          onBasemap={onBasemap}
          imageryMode={imageryMode}
          region={region}
          regionFocus={regionFocus}
          selectingRegion={selectingRegion}
          onRegion={onRegion}
          onCancelRegion={onCancelRegion}
          reducedMotion={reducedMotion}
          location={location}
          onAircraftSelect={onAircraftSelect}
        />
      </div>
      {section === 'Global View' || section === 'Timeline' ? null : section ===
        'Bookmarks' ? (
        <div className="section-empty bookmarks-list">
          <h2>Saved locations</h2>
          {bookmarks.length === 0 ? (
            <p>Nothing has been saved.</p>
          ) : (
            bookmarks.map((item) => (
              <div key={`${item.latitude},${item.longitude}`}>
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => onSelectLocation(item)}
                >
                  {item.name}
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => onRemoveBookmark(item)}
                  aria-label={`Remove ${item.name}`}
                >
                  Remove
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="section-empty">
          <StateMessage
            headingLevel={2}
            icon={
              section === 'Activity'
                ? 'activity'
                : section === 'Timeline'
                  ? 'timeline'
                  : 'bookmark'
            }
            title={
              section === 'Activity'
                ? 'No activity sources connected'
                : section === 'Timeline'
                  ? 'Your global timeline starts here'
                  : 'A place for your saved perspectives'
            }
          >
            {`${section} will become available when live data sources are integrated. No events are generated.`}
          </StateMessage>
          <button type="button" className="button secondary" onClick={onLayers}>
            View planned layers
          </button>
        </div>
      )}
      {aircraft?.enabled && aircraft.snapshot?.source.id === 'adsblol' && (
        <p className="data-attribution">
          <a
            href="https://www.adsb.lol/docs/open-data/api"
            target="_blank"
            rel="noreferrer"
          >
            Aircraft data: adsb.lol contributors
          </a>{' '}
          ·{' '}
          <a
            href="https://opendatacommons.org/licenses/odbl/1-0/"
            target="_blank"
            rel="noreferrer"
          >
            ODbL 1.0
          </a>{' '}
          · regional observations only
        </p>
      )}
      <details className="workspace-footnote">
        <summary>Data limitations</summary>
        <span>
          <Icon name="info" />
          {section === 'Global View'
            ? seismic?.enabled
              ? 'Earthquake catalog events may be revised; symbols are not impact areas or official warnings.'
              : weather?.enabled
                ? 'Weather is model-derived; discrete regional samples are not continuous coverage.'
                : maritime?.enabled
                  ? 'AIS may be delayed or incomplete. Vessel trails connect historical samples; no predicted routes.'
                  : satellites?.enabled
                    ? 'Satellite positions and dashed tracks are SGP4 predictions, not observed telemetry.'
                    : aircraft?.enabled
                      ? 'Aircraft coverage is regional and may be stale or incomplete.'
                      : 'Reference basemap only. Live data layers are not connected.'
            : 'Data integrations follow in future milestones.'}
        </span>
        <button type="button" className="text-button" onClick={onSearch}>
          Open search <Icon name="arrow" />
        </button>
      </details>
    </section>
  )
}
