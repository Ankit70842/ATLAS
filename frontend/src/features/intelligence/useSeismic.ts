import { useLayerEnabled, useLiveLoading } from './useLiveLoading'
import { historyFreshness, historySource } from '../timeline/model'
import { eventsAt } from '../timeline/model'
import { useTimeline } from '../timeline/useTimeline'
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  matchesSeismic,
  seismicDefaults,
  seismicRequest,
  seismicSourceStale,
  type SeismicSnapshot,
} from './seismic'
const EMPTY: SeismicSnapshot['events'] = []
export function useSeismicState() {
  const timeline = useTimeline()
  const historical = timeline?.clock.mode === 'historical'
  const selectedTime = historical ? timeline.clock.at : null
  const [enabled, setEnabled] = useLayerEnabled('seismic')
  const [days, setDays] = useState(1)
  const [snapshot, setSnapshot] = useState<SeismicSnapshot | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState(seismicDefaults)
  const [selected, select] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now)
  const [workspaceVisible, setWorkspaceVisible] = useState(true)
  const [tabVisible, setTabVisible] = useState(
    () => typeof document === 'undefined' || !document.hidden,
  )
  const request = useRef<AbortController | null>(null)
  const refreshWindow = useRef(false)
  async function load(refresh = false) {
    if (historical || !enabled || !workspaceVisible || !tabVisible) return
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    const deadline = setTimeout(() => controller.abort(), 15000)
    setLoading(true)
    setError('')
    try {
      const result = await seismicRequest(days, refresh, controller.signal)
      if (!controller.signal.aborted) {
        setSnapshot(result)
        setNow(Date.now())
      }
    } catch (reason) {
      if (request.current === controller && !controller.signal.aborted)
        setError(
          reason instanceof Error
            ? reason.message
            : 'Seismic data unavailable.',
        )
      else if (request.current === controller)
        setError('Seismic request timed out.')
    } finally {
      clearTimeout(deadline)
      if (request.current === controller) {
        request.current = null
        setLoading(false)
      }
    }
  }
  useLiveLoading(
    enabled,
    !!historical,
    load,
    () => {
      request.current?.abort()
      request.current = null
      setSnapshot(null)
      select(null)
      setError('')
      setLoading(false)
    },
    300000,
    false,
  )
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  })
  useEffect(() => {
    const change = () => {
      setNow(Date.now())
      setTabVisible(!document.hidden)
    }
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  useEffect(() => {
    if (historical || !enabled || !tabVisible || !workspaceVisible) return
    const timer = setTimeout(() => {
      const refresh = refreshWindow.current
      refreshWindow.current = false
      void loadRef.current(refresh)
    }, 0)
    const clock = setInterval(() => setNow(Date.now()), 60000)
    return () => {
      clearTimeout(timer)
      clearInterval(clock)
      request.current?.abort()
      request.current = null
    }
  }, [enabled, days, tabVisible, workspaceVisible, historical])
  const data = snapshot?.window_days === days ? snapshot : null
  const total = historical
    ? eventsAt(
        timeline.history?.events ?? EMPTY,
        timeline.clock.at,
        timeline.eventWindow,
      )
    : (data?.events ?? EMPTY)
  const visible = useMemo(
    () =>
      enabled && workspaceVisible && tabVisible
        ? total.filter((event) => matchesSeismic(event, filters))
        : EMPTY,
    [enabled, workspaceVisible, tabVisible, total, filters],
  )
  const selection = selected
    ? total.find((event) => event.id === selected)
    : undefined
  return {
    enabled,
    toggle: (next: boolean) => {
      setNow(Date.now())
      setEnabled(next)
      if (!next) {
        select(null)
        request.current?.abort()
        setLoading(false)
      }
    },
    days,
    setDays: (next: number) => {
      if (![1, 7, 30].includes(next) || next === days) return
      request.current?.abort()
      refreshWindow.current = true
      setDays(next)
      select(null)
      setLoading(false)
    },
    snapshot: historical
      ? {
          ...data,
          events: total,
          total: total.length,
          matched: total.length,
          window_days: days,
          window_start: timeline.history?.start ?? null,
          window_end: timeline.history?.end ?? null,
          generated_at: null,
          demo_clock: timeline.history?.demo ? timeline.history.start : null,
          truncated: timeline.history?.truncated ?? false,
          source: historySource(timeline?.history ?? null, 'seismic'),
          last_success_at:
            historyFreshness(timeline?.history ?? null, 'seismic')
              ?.last_success_at ?? null,
          expires_at: null,
          stale:
            historyFreshness(timeline?.history ?? null, 'seismic')?.stale ??
            false,
        }
      : data,
    loading: !historical && loading,
    error: historical ? '' : error,
    load,
    filters,
    setFilters,
    selected,
    select,
    selection,
    total,
    visible,
    now: selectedTime ?? now,
    stale: data ? !!error || seismicSourceStale(data, now) : false,
    feedLabel: enabled
      ? historical
        ? 'Historical earthquake occurrences'
        : loading
          ? 'Seismic loading'
          : error || data?.source.status === 'error'
            ? 'Seismic unavailable'
            : data?.source.demo
              ? 'DEMO earthquakes'
              : data?.source.status === 'ready'
                ? 'USGS earthquake catalog'
                : 'Seismic source unchecked'
      : null,
    setWorkspaceVisible: (next: boolean) => {
      setNow(Date.now())
      setWorkspaceVisible(next)
    },
  }
}
export const SeismicContext = createContext<ReturnType<
  typeof useSeismicState
> | null>(null)
export const useSeismic = () => useContext(SeismicContext)
