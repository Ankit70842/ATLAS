import { useLayerEnabled, useLiveLoading } from './useLiveLoading'
import { historyFreshness, historySource } from '../timeline/model'
import { observationsAt } from '../timeline/model'
import { useTimeline } from '../timeline/useTimeline'
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { intelligenceRequest, type Snapshot } from './api'
import {
  aircraftKey,
  defaultFilters,
  matchesAircraft,
  retainedAircraft,
} from './aircraft'

export function useAircraftState() {
  const timeline = useTimeline()
  const historical = timeline?.clock.mode === 'historical'
  const selectedTime = historical ? timeline.clock.at : null
  const [enabled, setEnabled] = useLayerEnabled('aircraft', true)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState(defaultFilters)
  const [selected, select] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now)
  const request = useRef<AbortController | null>(null)
  async function load(refresh = false) {
    if (historical || !enabled || request.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    try {
      const result = await intelligenceRequest(controller.signal, refresh)
      if (!controller.signal.aborted) {
        setSnapshot(result)
        setNow(Date.now())
      }
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : 'Aircraft API unavailable.',
        )
    } finally {
      if (request.current === controller) {
        setLoading(false)
        request.current = null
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
    180000,
    true,
  )
  useEffect(() => {
    if (historical || !enabled) return
    const timer = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [enabled, historical])
  useEffect(() => {
    if (historical) {
      request.current?.abort()
    }
  }, [historical])
  useEffect(() => () => request.current?.abort(), [])
  function toggle(value: boolean) {
    setNow(Date.now())
    request.current?.abort()
    request.current = null
    setLoading(false)
    setEnabled(value)
    if (!value) select(null)
  }
  const total = useMemo(
    () =>
      selectedTime !== null
        ? observationsAt(timeline?.history ?? null, 'aircraft', selectedTime)
        : retainedAircraft(
            snapshot?.objects ?? [],
            snapshot?.source.demo ?? false,
            now,
          ),
    [snapshot, now, selectedTime, timeline?.history],
  )
  const visible = useMemo(
    () => (enabled ? total.filter((obj) => matchesAircraft(obj, filters)) : []),
    [enabled, total, filters],
  )
  const selection = total.find((obj) => aircraftKey(obj) === selected) ?? null
  return {
    enabled,
    toggle,
    snapshot: historical
      ? {
          ...snapshot,
          source: historySource(timeline?.history ?? null, 'aircraft'),
          objects: total,
          total: total.length,
          last_success_at:
            historyFreshness(timeline?.history ?? null, 'aircraft')
              ?.last_success_at ?? null,
          expires_at: null,
          stale:
            historyFreshness(timeline?.history ?? null, 'aircraft')?.stale ??
            false,
        }
      : snapshot,
    loading: !historical && loading,
    error: historical ? '' : error,
    load,
    filters,
    setFilters,
    total,
    visible,
    selected,
    select,
    selection,
    now: selectedTime ?? now,
  }
}
type AircraftState = ReturnType<typeof useAircraftState>
export const AircraftContext = createContext<AircraftState | null>(null)
export const useAircraft = () => useContext(AircraftContext)
