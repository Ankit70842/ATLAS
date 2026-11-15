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
  const [enabled, setEnabled] = useState(false)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState(defaultFilters)
  const [selected, select] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now)
  const request = useRef<AbortController | null>(null)
  async function load(refresh = false) {
    if (!enabled || request.current) return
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
      if (!controller.signal.aborted) setLoading(false)
      if (request.current === controller) request.current = null
    }
  }
  useEffect(() => {
    if (!enabled) return
    const timer = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [enabled])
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
      retainedAircraft(
        snapshot?.objects ?? [],
        snapshot?.source.demo ?? false,
        now,
      ),
    [snapshot, now],
  )
  const visible = useMemo(
    () => (enabled ? total.filter((obj) => matchesAircraft(obj, filters)) : []),
    [enabled, total, filters],
  )
  const selection = total.find((obj) => aircraftKey(obj) === selected) ?? null
  return {
    enabled,
    toggle,
    snapshot,
    loading,
    error,
    load,
    filters,
    setFilters,
    total,
    visible,
    selected,
    select,
    selection,
    now,
  }
}
type AircraftState = ReturnType<typeof useAircraftState>
export const AircraftContext = createContext<AircraftState | null>(null)
export const useAircraft = () => useContext(AircraftContext)
