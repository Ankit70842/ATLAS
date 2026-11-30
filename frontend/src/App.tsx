import { LibraryPanel } from './features/library/LibraryPanel'
import type { IntelligenceObject } from './features/intelligence/api'
import { useGlobalLayers } from './features/global/GlobalContext'
import { useDataMode } from './features/intelligence/DataModeContext'
import { DataModeProvider } from './features/intelligence/DataModeProvider'
import { DataModeSelector } from './features/intelligence/DataModeSelector'
import { useTimeline } from './features/timeline/useTimeline'
import { TimelineProvider } from './features/timeline/TimelineProvider'
import { TimelinePanel } from './features/timeline/TimelinePanel'
import { SeismicProvider } from './features/intelligence/SeismicContext'
import { useSeismic } from './features/intelligence/useSeismic'
import { WeatherProvider } from './features/intelligence/WeatherContext'
import { useWeather } from './features/intelligence/useWeather'
import { SatelliteProvider } from './features/intelligence/SatelliteContext'
import { useSatellites } from './features/intelligence/useSatellites'
import { useAircraft } from './features/intelligence/useAircraft'
import { useEffect, useState } from 'react'
import { TrackingProvider } from './features/globe/TrackingContext'
import { useLocalIon } from './hooks/useLocalIon'
import { Icon } from './components/Icon'
import { IconButton } from './components/ui'
import { Modal } from './components/Modal'
import { Sidebar, type Section } from './features/navigation/Sidebar'
import { Viewport } from './features/viewport/Viewport'
import { Inspector, InspectorContent } from './features/inspector/Inspector'
import { LayerPanel } from './features/layers/LayerPanel'
import { SearchPanel } from './features/search/SearchPanel'
import { useInvestigation } from './features/search/useInvestigation'
import { RegionalPanel } from './features/search/RegionalPanel'
import type { Region, Result } from './features/search/investigation'
import { SettingsPanel } from './features/settings/SettingsPanel'
import { usePreferences } from './hooks/usePreferences'
import { useMediaQuery } from './hooks/useMediaQuery'
import { useBackendHealth } from './hooks/useBackendHealth'
import { StatusBar } from './app/StatusBar'
import { AircraftProvider } from './features/intelligence/AircraftContext'
import {
  insertLocation,
  readLocations,
  saveLocations,
  type Location,
} from './features/search/locations'

type Overlay =
  'search' | 'settings' | 'layers' | 'navigation' | 'region' | 'library' | null

export default function App() {
  return (
    <DataModeProvider>
      <TimelineProvider>
        <AircraftProvider>
          <SatelliteProvider>
            <WeatherProvider>
              <SeismicProvider>
                <TrackingProvider>
                  <Dashboard />
                </TrackingProvider>
              </SeismicProvider>
            </WeatherProvider>
          </SatelliteProvider>
        </AircraftProvider>
      </TimelineProvider>
    </DataModeProvider>
  )
}

function Dashboard() {
  const global = useGlobalLayers()
  const ion = useLocalIon()
  const dataMode = useDataMode()
  const investigation = useInvestigation()
  const [region, setRegion] = useState<Region | null>(null)
  const [regionFocus, setRegionFocus] = useState(0)
  const [selectingRegion, setSelectingRegion] = useState(false)
  const [resultNotice, setResultNotice] = useState('')
  const timeline = useTimeline()
  const aircraft = useAircraft()
  const satellites = useSatellites()
  const mobileTracking = aircraft?.enabled || satellites?.enabled
  const seismic = useSeismic()
  const weather = useWeather()
  const { preferences, storageAvailable, update, reset } = usePreferences()
  const { health, retry } = useBackendHealth()
  const desktop = useMediaQuery('(min-width: 1024px)')
  const compact =
    preferences.sidebar === 'compact' || preferences.sidebar === 'auto'
  const [section, setSectionState] = useState<Section>('Global View')
  function setSection(next: Section) {
    setSelectingRegion(false)
    setSectionState(next)
    if (next !== 'Global View' && next !== 'Timeline') timeline?.pause()
    seismic?.setWorkspaceVisible(next === 'Global View' || next === 'Timeline')
    weather?.setWorkspaceVisible(next === 'Global View' || next === 'Timeline')
    satellites?.setWorkspaceVisible(
      next === 'Global View' || next === 'Timeline',
    )
  }
  const [overlay, setOverlay] = useState<Overlay>(null)

  useEffect(() => {
    const open = () => setOverlay('library')
    window.addEventListener('atlas-open-library', open)
    return () => window.removeEventListener('atlas-open-library', open)
  }, [])
  function openSavedObject(obj: IntelligenceObject, historical: boolean) {
    aircraft?.select(null)
    satellites?.select(null)
    seismic?.select(null)
    if (obj.aircraft) {
      aircraft?.toggle(true)
      aircraft?.select(`${obj.source}/${obj.id}`)
    }
    if (obj.satellite) {
      satellites?.toggle(true)
      satellites?.select(obj.id)
      satellites?.focus(obj)
    }
    setLocation({
      name: obj.name,
      latitude: obj.latitude,
      longitude: obj.longitude,
      focusOnly: true,
    })
    setResultNotice(
      historical
        ? 'Saved historical data. Satellite positions are predictions; gaps are not filled.'
        : 'Selected from current loaded data.',
    )
    setSection('Global View')
    setInspectorOpen(true)
    setOverlay(null)
  }
  const [location, setLocation] = useState<Location | null>(null)
  const [recents, setRecents] = useState<Location[]>(() =>
    typeof window === 'undefined' ? [] : readLocations('atlas.recents.v1'),
  )
  const [bookmarks, setBookmarks] = useState<Location[]>(() =>
    typeof window === 'undefined' ? [] : readLocations('atlas.bookmarks.v1'),
  )
  const [storageError, setStorageError] = useState(false)
  function selectLocation(item: Location) {
    global?.explore(item)
    setInspectorOpen(true)
    seismic?.select(null)
    weather?.setLocation(item)
    if (weather?.enabled) {
      setInspectorOpen(true)
      aircraft?.select(null)
      satellites?.select(null)
    }
    const next = insertLocation(recents, item)
    setRecents(next)
    setStorageError(!saveLocations('atlas.recents.v1', next))
    setLocation({ ...item, focusOnly: false })
    setSection('Global View')
    setOverlay(null)
  }
  function selectResult(result: Result) {
    global?.select(null)
    const current = investigation.rows.find((row) => row.id === result.id)
    if (!current) {
      setResultNotice(
        'Result no longer available at the selected time. Search again.',
      )
      return
    }
    aircraft?.select(null)
    satellites?.select(null)
    seismic?.select(null)
    if (current.category === 'aircraft') aircraft?.select(current.target)
    else if (current.category === 'satellite') {
      satellites?.select(current.target)
      const object = satellites?.total.find(
        (o) => o.id === current.target && o.source === current.source,
      )
      if (object) satellites?.focus(object)
    } else if (current.category === 'seismic') seismic?.select(current.target)
    else
      weather?.inspectLocation({
        name: current.label,
        latitude: current.latitude,
        longitude: current.longitude,
      })
    if (current.category !== 'satellite')
      setLocation({
        focusOnly: true,
        name: current.label,
        latitude: current.latitude,
        longitude: current.longitude,
      })
    setResultNotice(
      current.visible
        ? ''
        : 'Selected record is hidden by layer visibility or filters; Inspector retains available details.',
    )
    setSection('Global View')
    setOverlay(null)
    setInspectorOpen(true)
  }
  function saveBookmark() {
    if (!location) return
    const next = insertLocation(bookmarks, location)
    setBookmarks(next)
    setStorageError(!saveLocations('atlas.bookmarks.v1', next))
  }
  function removeBookmark(item: Location) {
    const next = bookmarks.filter(
      (entry) =>
        entry.latitude !== item.latitude || entry.longitude !== item.longitude,
    )
    setBookmarks(next)
    setStorageError(!saveLocations('atlas.bookmarks.v1', next))
  }
  const [inspectorOpen, setInspectorOpen] = useState(false)
  useEffect(() => {
    const openReference = () => {
      setInspectorOpen(true)
      setOverlay(null)
    }
    window.addEventListener('atlas-reference-selected', openReference)
    return () =>
      window.removeEventListener('atlas-reference-selected', openReference)
  }, [])

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'k' &&
        !event.altKey &&
        !event.repeat
      ) {
        event.preventDefault()
        setInspectorOpen((open) => (desktop ? open : false))
        setOverlay('search')
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [desktop])
  function openOverlay(next: Overlay) {
    if (!desktop) setInspectorOpen(false)
    setOverlay(next)
  }
  function navigate(next: Section) {
    setSection(next)
    setOverlay(null)
  }
  const sidebar = (mobile = false) => (
    <Sidebar
      section={section}
      compact={mobile ? false : compact}
      mobile={mobile}
      onNavigate={navigate}
      onSearch={() => openOverlay('search')}
      onSettings={() => openOverlay('settings')}
      onLayers={() => openOverlay('layers')}
      onAnalytics={() => openOverlay('region')}
      onLibrary={() => openOverlay('library')}
      onCollapse={() =>
        update({ ...preferences, sidebar: compact ? 'expanded' : 'compact' })
      }
    />
  )
  return (
    <div
      className={`app-shell ${compact ? 'sidebar-compact' : ''}`}
      data-density={preferences.density}
      data-motion={preferences.motion}
    >
      <a className="skip-link" href="#main-workspace">
        Skip to workspace
      </a>
      <header className="topbar">
        <div className="brand-area">
          <IconButton
            className="mobile-menu"
            icon="menu"
            label="Open navigation"
            onClick={() => openOverlay('navigation')}
          />
          <a className="brand" href="/" title="ATLAS home">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" fill="none">
                <path d="m4 26 12-21 12 21M10 20h12M16 5v21" />
              </svg>
            </span>
            <span>
              ATLAS<span className="brand-subtitle">GLOBAL INTELLIGENCE</span>
            </span>
          </a>
        </div>
        <div className="toolbar-workspace">
          <span className="toolbar-divider" />
          <span className="current-section">{section}</span>
          <button
            type="button"
            className="global-search"
            onClick={() => openOverlay('search')}
            title="Open global search"
          >
            <Icon name="search" />
            <span>Global search</span>
            <kbd aria-hidden="true">Ctrl K</kbd>
          </button>
        </div>
        <div className="toolbar-actions">
          <DataModeSelector />
          <IconButton
            className="mobile-search"
            icon="search"
            label="Open global search"
            onClick={() => openOverlay('search')}
          />
        </div>
      </header>
      <div className="workspace-body">
        {desktop && (
          <aside className="sidebar" aria-label="Workspace navigation">
            {sidebar()}
          </aside>
        )}
        <main id="main-workspace" tabIndex={-1}>
          <div className="workspace-tools floating-tools">
            <IconButton
              icon="panel"
              label={inspectorOpen ? 'Hide inspector' : 'Open inspector'}
              aria-expanded={inspectorOpen}
              onClick={() => {
                setOverlay(null)
                setInspectorOpen(!inspectorOpen)
              }}
            />
          </div>
          <Viewport
            ionRevision={ion.revision}
            terrainEnabled={
              dataMode?.mode !== 'offline' && preferences.terrain === true
            }
            onBasemap={() => openOverlay('settings')}
            imageryMode={
              dataMode?.mode === 'offline' &&
              (preferences.imagery === 'osm' ||
                preferences.imagery === 'ion' ||
                preferences.imagery === 'sentinel')
                ? 'offline'
                : preferences.imagery === 'ion' && mobileTracking
                  ? 'sentinel'
                  : preferences.imagery
            }
            region={region}
            regionFocus={regionFocus}
            selectingRegion={selectingRegion}
            onRegion={(next) => {
              setRegion(next)
              setSelectingRegion(false)
              setOverlay('region')
            }}
            onCancelRegion={() => {
              setSelectingRegion(false)
              setOverlay('region')
            }}
            onAircraftSelect={() => setInspectorOpen(true)}
            location={location}
            bookmarks={bookmarks}
            onSelectLocation={selectLocation}
            onRemoveBookmark={removeBookmark}
            reducedMotion={preferences.motion === 'reduce'}
            section={section}
            onLayers={() => openOverlay('layers')}
            onSearch={() => openOverlay('search')}
          />
          {preferences.imagery === 'ion' &&
            mobileTracking &&
            dataMode?.mode !== 'offline' && (
              <details className="tracking-imagery-note">
                <summary>Tracking imagery</summary>
                <p>
                  EOX is used while aircraft or satellite layers are enabled
                  because Bing terms restrict asset tracking. Your HD
                  exploration preference and encrypted credentials are
                  preserved.
                </p>
              </details>
            )}
          <TimelinePanel
            reducedMotion={preferences.motion === 'reduce'}
            expanded={section === 'Timeline'}
          />
          {resultNotice && <p role="status">{resultNotice}</p>}
          {location && (
            <div className="selection-bar">
              <span>Selected: {location.name}</span>
              <button
                type="button"
                className="button secondary"
                onClick={saveBookmark}
              >
                Save location
              </button>
              {storageError && (
                <span role="status">
                  Browser storage unavailable; changes are session-only.
                </span>
              )}
            </div>
          )}
          <p className="sr-only">
            Aircraft observations require an enabled layer and configured
            source. Regional investigations use available retained data only.
          </p>
        </main>
        {desktop && inspectorOpen && (
          <Inspector
            onClose={() => setInspectorOpen(false)}
            onResultSelect={selectResult}
          />
        )}
      </div>
      <StatusBar health={health} onRetry={retry} />
      {overlay === 'search' && (
        <Modal
          title="Global search"
          onClose={() => setOverlay(null)}
          className="search-dialog"
        >
          <SearchPanel
            intelligence={investigation.rows}
            onResultSelect={selectResult}
            onSelect={selectLocation}
            recents={recents}
            onClearRecents={() => {
              setRecents([])
              setStorageError(!saveLocations('atlas.recents.v1', []))
            }}
          />
        </Modal>
      )}
      {overlay === 'region' && (
        <Modal
          title="Regional intelligence"
          onClose={() => setOverlay(null)}
          className="search-dialog"
        >
          <RegionalPanel
            region={region}
            onRegion={setRegion}
            data={investigation}
            onSelect={selectResult}
            onDraw={() => {
              setSection('Global View')
              setInspectorOpen(false)
              setOverlay(null)
              setSelectingRegion(true)
            }}
            onFocus={() => {
              setSection('Global View')
              setRegionFocus((value) => value + 1)
              setOverlay(null)
            }}
          />
        </Modal>
      )}
      {overlay === 'library' && (
        <Modal
          title="Saved tracking library"
          className="search-dialog"
          onClose={() => setOverlay(null)}
        >
          <LibraryPanel
            selected={aircraft?.selection ?? satellites?.selection ?? null}
            region={
              region ??
              (aircraft?.snapshot?.aircraft_region
                ? {
                    south: aircraft.snapshot.aircraft_region.south,
                    north: aircraft.snapshot.aircraft_region.north,
                    west: aircraft.snapshot.aircraft_region.west,
                    east: aircraft.snapshot.aircraft_region.east,
                  }
                : null)
            }
            onObject={openSavedObject}
          />
        </Modal>
      )}
      {overlay === 'settings' && (
        <Modal title="Workspace settings" onClose={() => setOverlay(null)}>
          <SettingsPanel
            ionConfigured={Boolean(ion.revision)}
            ionError={ion.error}
            ionBusy={ion.busy}
            onIonToken={ion.saveToken}
            preferences={preferences}
            storageAvailable={storageAvailable}
            onChange={update}
            onReset={reset}
          />
        </Modal>
      )}
      {overlay === 'layers' && (
        <Modal
          title="Intelligence layers"
          className="layers-dialog"
          modal={!desktop}
          onClose={() => setOverlay(null)}
        >
          <LayerPanel
            onSeismicLocate={(event) => {
              aircraft?.select(null)
              satellites?.select(null)
              seismic?.select(event.id)
              setLocation({
                focusOnly: true,
                name: event.place ?? event.id,
                latitude: event.latitude,
                longitude: event.longitude,
              })
              setSection('Global View')
              setOverlay(null)
              setInspectorOpen(true)
            }}
            onWeatherLocate={selectLocation}
            onLocate={(obj) => {
              seismic?.select(null)
              if (obj.category === 'satellite') aircraft?.select(null)
              else {
                satellites?.select(null)
                setLocation({
                  focusOnly: true,
                  name: obj.name,
                  latitude: obj.latitude,
                  longitude: obj.longitude,
                })
              }
              setSection('Global View')
              setOverlay(null)
              setInspectorOpen(true)
            }}
          />
        </Modal>
      )}
      {overlay === 'navigation' && (
        <Modal
          title="Navigation"
          className="navigation-dialog"
          onClose={() => setOverlay(null)}
        >
          {sidebar(true)}
        </Modal>
      )}
      {!desktop && inspectorOpen && overlay === null && (
        <Modal
          title="Inspector"
          className="inspector-dialog"
          onClose={() => setInspectorOpen(false)}
        >
          <InspectorContent onResultSelect={selectResult} />
        </Modal>
      )}
    </div>
  )
}
