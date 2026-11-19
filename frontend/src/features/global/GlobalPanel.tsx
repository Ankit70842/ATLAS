import { useEffect, useState, useSyncExternalStore } from 'react'
import { telemetryStore } from '../globe/telemetry'
import { useDataMode } from '../intelligence/DataModeContext'
import { useGlobalLayers } from './GlobalContext'
import {
  globalColors,
  globalNames,
  safeSourceUrl,
  type GlobalItem,
  type GlobalKind,
} from './model'
import './global.css'

export function GlobalDetails({ item }: { item: GlobalItem }) {
  const url = safeSourceUrl(item.url)
  return (
    <>
      <strong>{item.name}</strong>
      <p>{item.detail}</p>
      <p>
        {item.latitude.toFixed(4)}°, {item.longitude.toFixed(4)}°
      </p>
      {item.observed_at && (
        <p>
          Event geometry dated {item.observed_at}. Approximate location; no
          warning or forecast implied.
        </p>
      )}
      <p>
        Source: {item.source}
        {url && (
          <>
            {' '}
            ·{' '}
            <a href={url} target="_blank" rel="noopener noreferrer">
              Open source
            </a>
          </>
        )}
      </p>
    </>
  )
}

export function GlobalPanel() {
  const global = useGlobalLayers()
  const mode = useDataMode()?.mode
  const telemetry = useSyncExternalStore(
    telemetryStore.subscribe,
    telemetryStore.getSnapshot,
    telemetryStore.getServerSnapshot,
  )
  const [query, setQuery] = useState('')
  const [cameras, setCameras] = useState<
    { id: string; name: string; url: string; detail: string }[]
  >([])
  const [cameraState, setCameraState] = useState('Not loaded')
  const [showCameras, setShowCameras] = useState(false)
  const [cameraRevision, setCameraRevision] = useState(0)
  useEffect(() => {
    if (!showCameras) return
    const controller = new AbortController()
    void (async () => {
      setCameraState('Loading directory…')
      try {
        const response = await fetch('/api/v1/global/cameras', {
          signal: controller.signal,
        })
        if (!response.ok) throw Error()
        const data = await response.json()
        if (!controller.signal.aborted) {
          setCameras(data.items)
          setCameraState(
            'Official viewer directory · availability not monitored',
          )
        }
      } catch {
        if (!controller.signal.aborted)
          setCameraState('Directory unavailable. Try again.')
      }
    })()
    return () => controller.abort()
  }, [showCameras, cameraRevision])
  if (!global) return null
  const kinds: GlobalKind[] = ['airports', 'ports', 'hazards']
  const matches = global.visible.filter((item) =>
    `${item.name} ${item.detail}`.toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <section className="global-layers" aria-label="Global intelligence layers">
      <h3>Global intelligence layers</h3>
      <p className="panel-intro">
        Optional reference overlays. Airports and ports use bundled catalogs;
        they do not indicate current operations. These overlays are independent
        of the tracking timeline.
      </p>
      <button
        className="button secondary"
        disabled={!telemetry.focus || telemetry.moving || telemetry.following}
        onClick={global.loadArea}
      >
        Load map area
      </button>
      <p>
        Catalog area: {global.area.latitude.toFixed(2)}°,{' '}
        {global.area.longitude.toFixed(2)}° ±10°. Up to 400 nearest entries per
        catalog. Camera motion does not reload it.
      </p>
      {kinds.map((kind) => {
        const snapshot = global.snapshots[kind]
        return (
          <div className="global-layer-row" key={kind}>
            <label>
              <input
                type="checkbox"
                checked={global.enabled[kind]}
                onChange={(e) => global.toggle(kind, e.target.checked)}
              />{' '}
              <span style={{ color: globalColors[kind] }}>
                {globalNames[kind]}
              </span>
            </label>
            {global.enabled[kind] && (
              <>
                <p role="status">
                  {global.loading[kind]
                    ? 'Loading…'
                    : global.errors[kind] ||
                      snapshot?.error ||
                      snapshot?.status ||
                      'Waiting'}
                  {snapshot &&
                    !global.loading[kind] &&
                    !global.errors[kind] && (
                      <>
                        {' '}
                        ·{' '}
                        {kind === 'hazards' && mode === 'demo'
                          ? 0
                          : snapshot.items.length}{' '}
                        entries
                        {snapshot.truncated
                          ? ` of ${snapshot.matched} in area (limited)`
                          : ''}
                      </>
                    )}
                </p>
                {snapshot?.retrieved_at && (
                  <p>
                    Catalog retrieved {snapshot.retrieved_at.slice(0, 10)} ·{' '}
                    {snapshot.catalog_total} total worldwide · public domain
                  </p>
                )}
                {kind === 'hazards' && (
                  <>
                    <p>
                      NASA EONET · open wildfires, storms, volcanoes and floods
                      with geometry in the past 30 days. Maximum 200 events;
                      latest Point only. Approximate metadata, not an emergency
                      warning.
                    </p>
                    <p>
                      {mode === 'demo'
                        ? 'No synthetic hazard data is supplied.'
                        : mode === 'offline'
                          ? 'Offline: retained server memory only, cleared on restart.'
                          : 'Shared cache: at least 15 minutes between upstream attempts; no automatic polling.'}
                    </p>
                    <p>
                      Last successful fetch:{' '}
                      {snapshot?.last_success_at ?? 'none'}
                      {snapshot?.stale ? ' · retained/stale' : ''}
                    </p>
                  </>
                )}
              </>
            )}
          </div>
        )
      })}
      <button className="button secondary" onClick={global.refreshHazards}>
        Retry enabled overlays / read cache
      </button>
      <label className="global-filter">
        Find in loaded overlays
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <p>{matches.length} loaded matches · showing up to 40</p>
      <ul className="global-results">
        {matches.slice(0, 40).map((item) => (
          <li key={item.id}>
            <button className="text-button" onClick={() => global.locate(item)}>
              {item.name}
            </button>
            <small>
              {globalNames[item.kind]} · {item.source}
            </small>
          </li>
        ))}
      </ul>
      {global.selection && (
        <div className="global-details">
          <GlobalDetails item={global.selection} />
          <button className="text-button" onClick={() => global.select(null)}>
            Clear reference selection
          </button>
        </div>
      )}
      <details onToggle={(e) => setShowCameras(e.currentTarget.open)}>
        <summary>Public cameras · official NPS viewer links</summary>
        <p>
          22 US park/scenery viewers. NPS describes images refreshed about every
          15 minutes, not continuous video. Coordinates are absent from this
          directory, so no camera markers are plotted. ATLAS does not embed,
          proxy, record or poll camera images.
        </p>
        <p role="status">{cameraState}</p>
        <button
          className="text-button"
          onClick={() => setCameraRevision((s) => s + 1)}
        >
          Retry camera directory
        </button>
        <ul className="global-results">
          {cameras.map((camera) => (
            <li key={camera.id}>
              <a
                href={safeSourceUrl(camera.url)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {camera.name}
              </a>
              <small>{camera.detail} · NPS</small>
            </li>
          ))}
        </ul>
      </details>
      <p>
        <a
          href="https://ourairports.com/data/"
          target="_blank"
          rel="noopener noreferrer"
        >
          OurAirports
        </a>{' '}
        ·{' '}
        <a
          href="https://www.naturalearthdata.com/about/terms-of-use/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Natural Earth
        </a>{' '}
        ·{' '}
        <a
          href="https://eonet.gsfc.nasa.gov/what-is-eonet"
          target="_blank"
          rel="noopener noreferrer"
        >
          NASA EONET caveats
        </a>
      </p>
    </section>
  )
}
