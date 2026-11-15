import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { Location } from '../search/locations'
import { requestWeather, type WeatherResponse } from './weather'
export function useWeatherState() {
  const [enabled, setEnabled] = useState(false)
  const [overlay, setOverlay] = useState(false)
  const [regional, setRegional] = useState(false)
  const [opacity, setOpacity] = useState(0.7)
  const [location, setLocation] = useState<Location | null>(null)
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
  useEffect(() => {
    const change = () => {
      setNow(Date.now())
      setTabVisible(!document.hidden)
    }
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  useEffect(() => {
    if (!enabled || !workspaceVisible || !tabVisible || !location) return
    const controller = new AbortController()
    const deadline = setTimeout(() => controller.abort(), 15000)
    let disposed = false
    const start = setTimeout(() => {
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
    }, 0)
    return () => {
      clearTimeout(start)
      disposed = true
      clearTimeout(deadline)
      controller.abort()
      setLoading(false)
    }
  }, [enabled, regional, location, revision, workspaceVisible, tabVisible])
  useEffect(() => {
    if (!enabled || !workspaceVisible || !tabVisible) return
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [enabled, workspaceVisible, tabVisible])
  return {
    feedLabel: enabled
      ? loading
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
    setEnabled: (next: boolean) => {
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
    setLocation: (next: Location) => {
      setRegional(overlay)
      setData(null)
      setError('')
      setLocation(next)
    },
    data,
    loading,
    error,
    now,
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
    points:
      enabled && overlay && workspaceVisible && tabVisible
        ? (data?.points ?? [])
        : [],
  }
}
export const WeatherContext = createContext<ReturnType<
  typeof useWeatherState
> | null>(null)
export const useWeather = () => useContext(WeatherContext)
