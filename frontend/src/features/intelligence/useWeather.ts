import { useDataMode } from './DataModeContext'
import { getDataFocus } from './dataClient'
import { useLayerEnabled } from './useLiveLoading'
import { useTimeline } from '../timeline/useTimeline'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { Location } from '../search/locations'
import { requestWeather, type WeatherResponse } from './weather'
export function useWeatherState() {
  const dataMode = useDataMode()
  const mode = dataMode?.mode
  const timeline = useTimeline()
  const historical = timeline?.clock.mode === 'historical'
  const selectedTime = historical ? timeline.clock.at : null
  const [enabled, setEnabled] = useLayerEnabled('weather')
  const [overlay, setOverlay] = useState(!!mode)
  const [regional, setRegional] = useState(false)
  const [opacity, setOpacity] = useState(0.7)
  const [location, setLocation] = useState<Location | null>(() =>
    mode ? { name: 'Camera focus', latitude: 47, longitude: 8 } : null,
  )
  const [inspectionLocation, inspectLocation] = useState<Location | null>(null)
  const [data, setData] = useState<WeatherResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [revision, refreshRevision] = useState(0)
  const [now, setNow] = useState(Date.now)
  const [workspaceVisible, setWorkspaceVisible] = useState(true)
  const [tabVisible, setTabVisible] = useState(
    () => typeof document === 'undefined' || !document.hidden,
  )
  const lastRefresh = useRef(0)
  const followingCamera = useRef(true)
  useEffect(() => {
    if (!mode) return
    const focus = (event: Event) => {
      if (!followingCamera.current) return
      const point = (
        event as CustomEvent<{ latitude: number; longitude: number }>
      ).detail
      setLocation((previous) =>
        previous?.latitude === point.latitude &&
        previous.longitude === point.longitude
          ? previous
          : { ...point, name: 'Camera focus' },
      )
    }
    window.addEventListener('atlas-focus', focus)
    return () => window.removeEventListener('atlas-focus', focus)
  }, [mode])
  useEffect(() => {
    const change = () => {
      setNow(Date.now())
      setTabVisible(!document.hidden)
    }
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  useEffect(() => {
    if (historical || !enabled || !workspaceVisible || !tabVisible || !location)
      return
    const controller = new AbortController()
    const deadline = setTimeout(() => controller.abort(), 15000)
    let disposed = false
    const start = setTimeout(
      () => {
        if (disposed) return
        setLoading(true)
        setError('')
        setData(null)
        requestWeather(
          location.latitude,
          location.longitude,
          regional,
          controller.signal,
        )
          .then((result) => {
            if (!disposed) setData(result)
          })
          .catch((reason: unknown) => {
            if (!disposed)
              setError(
                reason instanceof Error && reason.name !== 'AbortError'
                  ? reason.message
                  : 'Weather request timed out.',
              )
          })
          .finally(() => {
            clearTimeout(deadline)
            if (!disposed) setLoading(false)
          })
      },
      mode ? 1200 : 0,
    )
    return () => {
      clearTimeout(start)
      disposed = true
      clearTimeout(deadline)
      controller.abort()
      setLoading(false)
    }
  }, [
    enabled,
    regional,
    location,
    revision,
    workspaceVisible,
    tabVisible,
    historical,
    mode,
  ])
  useEffect(() => {
    if (historical || !enabled || !workspaceVisible || !tabVisible) return
    const timer = setInterval(() => setNow(Date.now()), 30000)
    const poll =
      mode && mode !== 'offline'
        ? setInterval(() => refreshRevision((value) => value + 1), 600000)
        : undefined
    return () => {
      clearInterval(timer)
      clearInterval(poll)
    }
  }, [enabled, workspaceVisible, tabVisible, historical, mode])
  const temporalData =
    historical && timeline.history?.demo && timeline.history.weather
      ? {
          ...timeline.history.weather,
          points: timeline.history.weather.points.filter(
            (point) =>
              Date.parse(point.valid_at) <= selectedTime! &&
              selectedTime! <
                Date.parse(point.valid_at) +
                  (point.interval_seconds ?? 0) * 1000,
          ),
        }
      : null
  return {
    feedLabel: enabled
      ? historical
        ? 'Historical weather: timestamped demo only'
        : loading
          ? 'Weather loading'
          : error || data?.status === 'error'
            ? 'Weather unavailable'
            : data?.demo
              ? 'DEMO weather'
              : data?.status === 'ready'
                ? 'Open-Meteo model current'
                : 'Weather source unavailable/unchecked'
      : null,
    enabled,
    inspectionLocation,
    inspectLocation,
    setEnabled: (next: boolean) => {
      inspectLocation(null)
      setNow(Date.now())
      setData(null)
      setError('')
      setEnabled(next)
    },
    overlay,
    setOverlay: (next: boolean) => {
      setOverlay(next)
      if (next) setRegional(true)
    },
    opacity,
    setOpacity,
    location,
    followCamera: () => {
      followingCamera.current = true
      inspectLocation(null)
      setLocation({ ...getDataFocus(), name: 'Camera focus' })
    },
    setLocation: (next: Location) => {
      followingCamera.current = false
      inspectLocation(null)
      setRegional(overlay)
      setData(null)
      setError('')
      setLocation(next)
    },
    data: historical ? temporalData : data,
    loading: historical ? false : loading,
    error: historical
      ? temporalData?.points.length
        ? ''
        : 'Weather unavailable at selected time; no retained historical model series.'
      : error,
    now: selectedTime ?? now,
    workspaceVisible,
    setWorkspaceVisible: (next: boolean) => {
      setNow(Date.now())
      setWorkspaceVisible(next)
    },
    refresh: () => {
      if (Date.now() - lastRefresh.current < 10000) return
      lastRefresh.current = Date.now()
      refreshRevision((v) => v + 1)
    },
    points: historical
      ? enabled && overlay && workspaceVisible && tabVisible
        ? (temporalData?.points ?? [])
        : []
      : enabled && overlay && workspaceVisible && tabVisible
        ? (data?.points ?? [])
        : [],
  }
}
export const WeatherContext = createContext<ReturnType<
  typeof useWeatherState
> | null>(null)
export const useWeather = () => useContext(WeatherContext)
