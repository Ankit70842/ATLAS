import { useGlobalLayers } from '../global/GlobalContext'
import { useTimeline } from '../timeline/useTimeline'
import { useTracking } from './TrackingContext'
import { aircraftKey, observationStale } from '../intelligence/aircraft'
import { useDataMode } from '../intelligence/DataModeContext'
import { aircraftRegion } from './aircraftRegion'
import { setDataFocus } from '../intelligence/dataClient'
import {
  imageryNames,
  type ImageryMode,
  type ImageryState,
} from './imageryConfig'
import { useSeismic } from '../intelligence/useSeismic'
import { SeismicLegend } from '../intelligence/SeismicLegend'
import { WeatherLegend } from '../intelligence/WeatherLegend'
import { useWeather } from '../intelligence/useWeather'
import { useEffect, useRef, useState } from 'react'
import { IconButton, StateMessage } from '../../components/ui'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { telemetryStore } from './telemetry'
import type { CameraCommand, GlobeHandle, GlobeStatus } from './types'
import './globe.css'
import type { Location } from '../search/locations'
import { useSatellites } from '../intelligence/useSatellites'
import { useAircraft } from '../intelligence/useAircraft'
import type { Region } from '../search/investigation'

export function GlobeViewer({
  ionRevision = '',
  terrainEnabled = false,
  imageryMode = 'offline',
  onBasemap,
  reducedMotion,
  location,
  onAircraftSelect,
  region,
  regionFocus,
  selectingRegion,
  onRegion,
  onCancelRegion,
}: {
  ionRevision?: string
  terrainEnabled?: boolean
  imageryMode?: ImageryMode
  onBasemap?: () => void
  reducedMotion: boolean
  location?: Location | null
  onAircraftSelect?: () => void
  region?: Region | null
  regionFocus?: number
  selectingRegion?: boolean
  onRegion?: (region: Region) => void
  onCancelRegion?: () => void
}) {
  const global = useGlobalLayers()
  const eventTimeline = useTimeline()?.clock
  const setEventClock = global?.news?.setClock
  useEffect(() => {
    setEventClock?.(
      eventTimeline?.mode === 'historical'
        ? { at: eventTimeline.at, start: eventTimeline.start }
        : null,
    )
  }, [
    eventTimeline?.mode,
    eventTimeline?.at,
    eventTimeline?.start,
    setEventClock,
  ])
  const globalRef = useRef(global)
  useEffect(() => {
    globalRef.current = global
    handle.current?.globalLayers?.(
      global?.selection && !global.visible.includes(global.selection)
        ? [...global.visible, global.selection]
        : (global?.visible ?? []),
      global?.selection?.id,
    )
  }, [global])
  const tracking = useTracking()
  const trackingRef = useRef(tracking)
  useEffect(() => {
    trackingRef.current = tracking
  }, [tracking])
  const dataMode = useDataMode()?.mode
  const historical = useTimeline()?.clock.mode === 'historical'
  const systemMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const smooth = !historical && !reducedMotion && !systemMotion
  const smoothRef = useRef(smooth)
  useEffect(() => {
    smoothRef.current = smooth
  }, [smooth])
  const imageryRef = useRef(imageryMode)
  const ionRef = useRef(ionRevision)
  useEffect(() => {
    ionRef.current = ionRevision
    handle.current?.configureIon?.(ionRevision)
  }, [ionRevision])
  const terrainRef = useRef(terrainEnabled)
  const [terrainStatus, setTerrainStatus] = useState('Ellipsoid surface')
  useEffect(() => {
    terrainRef.current = terrainEnabled
    handle.current?.terrain?.(terrainEnabled)
  }, [terrainEnabled])
  const [imageryStatus, setImageryStatus] = useState<ImageryState>({
    active: 'offline',
    phase: 'ready',
    message: imageryNames.offline,
  })
  useEffect(() => {
    imageryRef.current = imageryMode
    handle.current?.imagery?.(imageryMode)
  }, [imageryMode])
  const regionState = useRef({
    region,
    selectingRegion,
    onRegion,
    onCancelRegion,
  })
  useEffect(() => {
    regionState.current = { region, selectingRegion, onRegion, onCancelRegion }
  }, [region, selectingRegion, onRegion, onCancelRegion])
  const seismic = useSeismic()
  const seismicRef = useRef(seismic)
  useEffect(() => {
    seismicRef.current = seismic
    handle.current?.seismic?.(seismic?.visible ?? [], seismic?.selected ?? null)
  }, [seismic])
  const weather = useWeather()
  const weatherRef = useRef(weather)
  useEffect(() => {
    weatherRef.current = weather
    handle.current?.weather?.(weather?.points ?? [], weather?.opacity ?? 0.7)
  }, [weather])
  const aircraft = useAircraft()
  const satellites = useSatellites()
  const satelliteRef = useRef(satellites)
  useEffect(() => {
    satelliteRef.current = satellites
    handle.current?.satellites?.(
      satellites?.visible ?? [],
      satellites?.selected ?? null,
      satellites?.track ?? null,
      satellites?.predictionPending ?? false,
      satellites?.orbit ?? null,
      satellites?.showTrack ?? false,
    )
  }, [satellites])
  const aircraftRef = useRef(aircraft)
  const selectRef = useRef(onAircraftSelect)
  useEffect(() => {
    aircraftRef.current = aircraft
    selectRef.current = onAircraftSelect
    handle.current?.aircraft?.(
      aircraft?.visible ?? [],
      aircraft?.selected ?? null,
      aircraft?.now ?? Date.now(),
      smooth,
    )
  }, [aircraft, onAircraftSelect, smooth])
  const container = useRef<HTMLDivElement>(null)
  const handle = useRef<GlobeHandle | null>(null)
  const [status, setStatus] = useState<GlobeStatus>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const pendingLocation = useRef(location)
  const motion = useRef(reducedMotion || systemMotion)
  useEffect(() => {
    handle.current?.aircraftTrail?.(aircraft?.showTrail ? aircraft.trail : [])
  }, [aircraft?.showTrail, aircraft?.trail])
  useEffect(() => {
    handle.current?.follow?.(tracking?.target ?? null, motion.current)
    return () => handle.current?.follow?.(null, motion.current)
  }, [tracking?.target])
  useEffect(() => {
    const target = trackingRef.current?.target
    if (!target) return
    if (target.kind === 'aircraft') {
      const object = aircraft?.visible.find(
        (o) => aircraftKey(o) === target.key,
      )
      if (
        !object ||
        aircraft?.selected !== target.key ||
        aircraft.error ||
        aircraft.snapshot?.source.status === 'error' ||
        (target.perspective === 'behind' &&
          (object.heading === null ||
            (object.speed ?? 0) <= 10 ||
            object.aircraft?.on_ground)) ||
        (!aircraft.snapshot?.source.demo &&
          aircraft.now - Date.parse(object.observed_at) > 300000)
      )
        trackingRef.current?.stop(
          'Follow stopped: aircraft hidden, unavailable or last observation old.',
        )
    } else {
      const object = satellites?.visible.find((o) => o.id === target.key)
      if (
        !object ||
        satellites?.selected !== target.key ||
        satellites.error ||
        satellites.snapshot?.source.status === 'error' ||
        (!!satellites.trackError && !satellites.orbit) ||
        satellites.positionStale ||
        object.satellite?.element_stale
      )
        trackingRef.current?.stop(
          'Follow stopped: satellite prediction unavailable or stale.',
        )
    }
  }, [aircraft, satellites, tracking?.target])
  useEffect(() => {
    if (trackingRef.current?.target)
      trackingRef.current.stop('Follow stopped: data mode or timeline changed.')
  }, [dataMode, historical])
  useEffect(() => {
    if (tracking?.overview) handle.current?.command('home', motion.current)
  }, [tracking?.overview])
  useEffect(() => {
    handle.current?.region?.(region ?? null, false, motion.current)
  }, [region])
  useEffect(() => {
    if (regionFocus)
      handle.current?.region?.(
        regionState.current.region ?? null,
        true,
        motion.current,
      )
  }, [regionFocus])
  useEffect(() => {
    handle.current?.selectRegion?.(
      selectingRegion ? (value) => regionState.current.onRegion?.(value) : null,
    )
    if (!selectingRegion) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        regionState.current.onCancelRegion?.()
      }
    }
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('keydown', escape)
      handle.current?.selectRegion?.(null)
    }
  }, [selectingRegion])
  useEffect(() => {
    motion.current = reducedMotion || systemMotion
  }, [reducedMotion, systemMotion])
  useEffect(() => {
    if (
      global?.focus &&
      (!trackingRef.current?.target || global.focus.id === 'overview')
    ) {
      if (global.focus.id === 'overview')
        trackingRef.current?.stop('Returned to regional overview.')
      handle.current?.locate?.(
        { ...global.focus, focusOnly: true },
        motion.current,
      )
    }
  }, [global?.focus])

  useEffect(() => {
    if (satellites?.focusTarget)
      handle.current?.focusSatellite?.(satellites.focusTarget, motion.current)
  }, [satellites?.focusTarget])
  useEffect(() => {
    pendingLocation.current = location
    if (location) handle.current?.locate?.(location, motion.current)
  }, [location])
  useEffect(() => {
    const controller = new AbortController()
    let aircraftCell = ''
    let aircraftTimer: ReturnType<typeof setTimeout> | undefined
    let focusCell = ''
    let scheduledCell = ''
    let focusTimer: ReturnType<typeof setTimeout> | undefined
    const deadline = setTimeout(() => {
      clearTimeout(focusTimer)
      clearTimeout(aircraftTimer)
      controller.abort()
      setStatus({
        kind: 'error',
        message:
          'Globe initialization timed out. Check local Cesium assets and graphics support, then retry.',
      })
    }, 15000)
    void import('./engine')
      .then(({ createGlobe }) => {
        if (controller.signal.aborted || !container.current) return null
        return createGlobe(container.current, {
          signal: controller.signal,
          reducedMotion: () => motion.current,
          onGlobalSelect: (id) => {
            globalRef.current?.select(id)
            selectRef.current?.()
          },
          onDeselect: () => {
            globalRef.current?.select(null)
            if (!trackingRef.current?.target) {
              aircraftRef.current?.select(null)
              satelliteRef.current?.select(null)
              seismicRef.current?.select(null)
            }
          },
          onFollowStop: (message) => trackingRef.current?.stop(message),
          onSeismicSelect: (id) => {
            globalRef.current?.select(null)
            aircraftRef.current?.select(null)
            satelliteRef.current?.select(null)
            seismicRef.current?.select(id)
            selectRef.current?.()
          },
          onSeismicClusterSelect: (ids) =>
            handle.current?.focusSeismicCluster?.(ids, motion.current),
          onSatelliteSelect: (key) => {
            globalRef.current?.select(null)
            seismicRef.current?.select(null)
            aircraftRef.current?.select(null)
            satelliteRef.current?.select(key)
            selectRef.current?.()
          },
          onAircraftSelect: (key) => {
            globalRef.current?.select(null)
            seismicRef.current?.select(null)
            satelliteRef.current?.select(null)
            aircraftRef.current?.select(key)
            selectRef.current?.()
          },
          onStatus: (next) => {
            if (!controller.signal.aborted) {
              if (next.kind === 'error') telemetryStore.clear()
              setStatus((previous) =>
                previous.kind === 'error' ? previous : next,
              )
            }
          },
          onTelemetry: (data) => {
            if (!controller.signal.aborted) {
              telemetryStore.publish(data)
              window.dispatchEvent(
                new CustomEvent('atlas-aircraft-motion', {
                  detail: {
                    moving: !!data.moving,
                    following:
                      !!data.following || !!trackingRef.current?.target,
                  },
                }),
              )
              const candidate = aircraftRegion(data.focus ?? null)
              const blocked =
                data.moving || data.following || trackingRef.current?.target
              const nextCell = blocked
                ? 'moving'
                : candidate
                  ? `${candidate.latitude}/${candidate.longitude}`
                  : 'sky'
              if (nextCell !== aircraftCell) {
                aircraftCell = nextCell
                clearTimeout(aircraftTimer)
                if (blocked)
                  window.dispatchEvent(
                    new CustomEvent('atlas-aircraft-region', { detail: null }),
                  )
                if (!blocked)
                  aircraftTimer = setTimeout(() => {
                    if (!controller.signal.aborted)
                      window.dispatchEvent(
                        new CustomEvent('atlas-aircraft-region', {
                          detail: candidate,
                        }),
                      )
                  }, 1500)
              }
              const camera = data.focus ?? data.camera
              if (camera) {
                const latitude = Math.round(camera.latitude)
                const longitude = Math.round(camera.longitude)
                const cell = `${latitude}/${longitude}`
                if (cell !== scheduledCell) {
                  scheduledCell = cell
                  clearTimeout(focusTimer)
                  if (cell === focusCell) return
                  focusTimer = setTimeout(() => {
                    if (controller.signal.aborted) return
                    focusCell = cell
                    setDataFocus(latitude, longitude)
                    window.dispatchEvent(
                      new CustomEvent('atlas-focus', {
                        detail: { latitude, longitude },
                      }),
                    )
                  }, 1200)
                }
              }
            }
          },
          onImagery: (state) => {
            if (!controller.signal.aborted) setImageryStatus(state)
          },
          ionRevision: ionRef.current,
          onTerrain: setTerrainStatus,
        })
      })
      .then((globe) => {
        clearTimeout(deadline)
        if (controller.signal.aborted) globe?.destroy()
        else {
          handle.current = globe ?? null
          globe?.globalLayers?.(
            globalRef.current?.visible ?? [],
            globalRef.current?.selection?.id,
          )
          globe?.configureIon?.(ionRef.current)
          globe?.imagery?.(imageryRef.current)
          globe?.terrain?.(terrainRef.current)
          globe?.region?.(
            regionState.current.region ?? null,
            false,
            motion.current,
          )
          globe?.selectRegion?.(
            regionState.current.selectingRegion
              ? (value) => regionState.current.onRegion?.(value)
              : null,
          )
          globe?.seismic?.(
            seismicRef.current?.visible ?? [],
            seismicRef.current?.selected ?? null,
          )
          globe?.weather?.(
            weatherRef.current?.points ?? [],
            weatherRef.current?.opacity ?? 0.7,
          )
          globe?.satellites?.(
            satelliteRef.current?.visible ?? [],
            satelliteRef.current?.selected ?? null,
            satelliteRef.current?.track ?? null,
            satelliteRef.current?.predictionPending ?? false,
            satelliteRef.current?.orbit ?? null,
            satelliteRef.current?.showTrack ?? false,
          )
          if (satelliteRef.current?.focusTarget)
            globe?.focusSatellite?.(
              satelliteRef.current.focusTarget,
              motion.current,
            )
          globe?.aircraft?.(
            aircraftRef.current?.visible ?? [],
            aircraftRef.current?.selected ?? null,
            aircraftRef.current?.now ?? Date.now(),
            smoothRef.current,
          )
          globe?.aircraftTrail?.(
            aircraftRef.current?.showTrail ? aircraftRef.current.trail : [],
          )
          if (globe && pendingLocation.current)
            globe.locate?.(pendingLocation.current, motion.current)
        }
      })
      .catch(() => {
        clearTimeout(deadline)
        if (!controller.signal.aborted)
          setStatus({
            kind: 'error',
            message:
              'Unable to start the 3D Earth. Enable WebGL and browser graphics acceleration, and verify Cesium assets are served.',
          })
      })
    return () => {
      clearTimeout(deadline)
      clearTimeout(focusTimer)
      clearTimeout(aircraftTimer)
      controller.abort()
      handle.current?.destroy()
      handle.current = null
      telemetryStore.clear()
    }
  }, [attempt])
  function retry() {
    setStatus({ kind: 'loading' })
    setAttempt((value) => value + 1)
  }
  function command(value: CameraCommand) {
    if (selectingRegion) return
    handle.current?.command(value, reducedMotion || systemMotion)
  }
  return (
    <div className="globe-root" aria-label="Interactive 3D Earth">
      <div ref={container} className="cesium-host" />
      {tracking?.target && (
        <div className="tracking-banner" role="status">
          Following {tracking.target.kind} ·{' '}
          {tracking.target.kind === 'aircraft' &&
          aircraft?.selection &&
          !aircraft.snapshot?.source.demo &&
          observationStale(aircraft.selection, aircraft.now)
            ? 'Old observation: position held until refresh'
            : 'bounded display motion'}{' '}
          <button className="text-button" onClick={() => tracking.stop()}>
            Exit Follow
          </button>
        </div>
      )}
      {selectingRegion && (
        <div className="region-drawing" role="status">
          Select two opposite corners on the Earth. The shorter longitude span
          is used; use manual bounds for spans over 180°. Camera controls are
          paused.{' '}
          <button className="button secondary" onClick={onCancelRegion}>
            Cancel region selection
          </button>{' '}
          Escape cancels.
        </div>
      )}
      {status.kind === 'loading' && (
        <div className="globe-message">
          <StateMessage
            headingLevel={2}
            title="Loading 3D Earth"
            variant="loading"
          >
            Initializing the renderer and local Natural Earth basemap. No
            credentials are required.
          </StateMessage>
        </div>
      )}
      {status.kind === 'error' && (
        <div className="globe-message">
          <StateMessage
            headingLevel={2}
            title="Globe unavailable"
            variant="error"
          >
            {status.message}
          </StateMessage>
          <button type="button" className="button secondary" onClick={retry}>
            Retry globe
          </button>
        </div>
      )}
      {status.kind === 'warning' && (
        <div className="globe-warning" role="status">
          <span>{status.message}</span>
          <button type="button" className="text-button" onClick={retry}>
            Retry globe
          </button>
        </div>
      )}
      {status.kind === 'ready' && imageryStatus.phase !== 'ready' && (
        <div className="globe-imagery-notice" role="status">
          {imageryStatus.phase === 'loading'
            ? 'Loading imagery…'
            : 'Offline imagery fallback · see map sources'}
        </div>
      )}
      <div
        className="globe-controls"
        role="group"
        aria-label="Globe camera controls"
      >
        <IconButton
          label="Zoom in"
          icon="plus"
          onClick={() => command('zoom-in')}
          disabled={status.kind === 'loading' || status.kind === 'error'}
        />
        <IconButton
          label="Zoom out"
          icon="minus"
          onClick={() => command('zoom-out')}
          disabled={status.kind === 'loading' || status.kind === 'error'}
        />
        <span className="camera-separator" />
        {onBasemap && (
          <IconButton
            label="Change basemap"
            icon="layers"
            onClick={onBasemap}
          />
        )}
        <IconButton
          label="Home view"
          icon="home"
          onClick={() => command('home')}
          disabled={status.kind === 'loading' || status.kind === 'error'}
        />
        <IconButton
          label="Reset view over current location"
          icon="refresh"
          onClick={() => command('reset')}
          disabled={status.kind === 'loading' || status.kind === 'error'}
        />
        <IconButton
          label="North-up orientation"
          icon="north"
          onClick={() => command('north')}
          disabled={status.kind === 'loading' || status.kind === 'error'}
        />
      </div>
      <details className="globe-legends" aria-label="Map sources and legends">
        <summary>Map sources & legends</summary>
        <div
          className="imagery-status"
          role="status"
          aria-label="Basemap status"
        >
          <strong>{imageryNames[imageryStatus.active]}</strong>
          {terrainEnabled && <span>{terrainStatus}</span>}
          {imageryStatus.phase !== 'ready' && (
            <span>{imageryStatus.message}</span>
          )}
          {imageryStatus.phase === 'fallback' && (
            <button type="button" className="text-button" onClick={retry}>
              Retry globe
            </button>
          )}
        </div>
        <SeismicLegend />
        <WeatherLegend />
      </details>
      <p className="globe-help">
        Drag to rotate · Scroll to zoom · Ctrl + drag to tilt
      </p>
      <span className="globe-mode">
        3D EARTH <span className="small-dot" /> ELLIPSOID TERRAIN
      </span>
    </div>
  )
}
