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
import { useMaritime } from '../intelligence/useMaritime'
import { useSatellites } from '../intelligence/useSatellites'
import { useAircraft } from '../intelligence/useAircraft'

export function GlobeViewer({
  reducedMotion,
  location,
  onAircraftSelect,
}: {
  reducedMotion: boolean
  location?: Location | null
  onAircraftSelect?: () => void
}) {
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
  const maritime = useMaritime()
  const maritimeRef = useRef(maritime)
  useEffect(() => {
    maritimeRef.current = maritime
    handle.current?.vessels?.(
      maritime?.visible ?? [],
      maritime?.selected ?? null,
      maritime?.trail ?? null,
      maritime?.now ?? Date.now(),
    )
  }, [maritime])
  const satelliteRef = useRef(satellites)
  useEffect(() => {
    satelliteRef.current = satellites
    handle.current?.satellites?.(
      satellites?.visible ?? [],
      satellites?.selected ?? null,
      satellites?.track ?? null,
      satellites?.predictionPending ?? false,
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
    )
  }, [aircraft, onAircraftSelect])
  const container = useRef<HTMLDivElement>(null)
  const handle = useRef<GlobeHandle | null>(null)
  const [status, setStatus] = useState<GlobeStatus>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const systemMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const pendingLocation = useRef(location)
  const motion = useRef(reducedMotion || systemMotion)
  useEffect(() => {
    motion.current = reducedMotion || systemMotion
  }, [reducedMotion, systemMotion])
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
    const deadline = setTimeout(() => {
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
          onSeismicSelect: (id) => {
            aircraftRef.current?.select(null)
            satelliteRef.current?.select(null)
            maritimeRef.current?.select(null)
            seismicRef.current?.select(id)
            selectRef.current?.()
          },
          onSeismicClusterSelect: (ids) =>
            handle.current?.focusSeismicCluster?.(ids, motion.current),
          onVesselSelect: (key) => {
            seismicRef.current?.select(null)
            aircraftRef.current?.select(null)
            satelliteRef.current?.select(null)
            maritimeRef.current?.select(key)
            selectRef.current?.()
          },
          onSatelliteSelect: (key) => {
            seismicRef.current?.select(null)
            maritimeRef.current?.select(null)
            aircraftRef.current?.select(null)
            satelliteRef.current?.select(key)
            selectRef.current?.()
          },
          onAircraftSelect: (key) => {
            seismicRef.current?.select(null)
            maritimeRef.current?.select(null)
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
            if (!controller.signal.aborted) telemetryStore.publish(data)
          },
          ionToken: import.meta.env.VITE_CESIUM_ION_TOKEN,
        })
      })
      .then((globe) => {
        clearTimeout(deadline)
        if (controller.signal.aborted) globe?.destroy()
        else {
          handle.current = globe ?? null
          globe?.seismic?.(
            seismicRef.current?.visible ?? [],
            seismicRef.current?.selected ?? null,
          )
          globe?.weather?.(
            weatherRef.current?.points ?? [],
            weatherRef.current?.opacity ?? 0.7,
          )
          globe?.vessels?.(
            maritimeRef.current?.visible ?? [],
            maritimeRef.current?.selected ?? null,
            maritimeRef.current?.trail ?? null,
            maritimeRef.current?.now ?? Date.now(),
          )
          globe?.satellites?.(
            satelliteRef.current?.visible ?? [],
            satelliteRef.current?.selected ?? null,
            satelliteRef.current?.track ?? null,
            satelliteRef.current?.predictionPending ?? false,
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
    handle.current?.command(value, reducedMotion || systemMotion)
  }
  return (
    <div className="globe-root" aria-label="Interactive 3D Earth">
      <div ref={container} className="cesium-host" />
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
      <SeismicLegend />
      <WeatherLegend />
      <p className="globe-help">
        Drag to rotate · Scroll to zoom · Ctrl + drag to tilt
      </p>
      <span className="globe-mode">
        3D EARTH <span className="small-dot" /> ELLIPSOID TERRAIN
      </span>
    </div>
  )
}
