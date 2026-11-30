import { useLayerEnabled, useLiveLoading } from './useLiveLoading'
import { useTimeline } from '../timeline/useTimeline'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import type { IntelligenceObject, Snapshot } from './api'
import {
  orbitRequest,
  type Orbit,
  matchesSatellite,
  satelliteRequest,
  trackRequest,
  type GroundTrack,
} from './satellites'

function useTabVisible() {
  const [visible, setVisible] = useState(
    () => typeof document === 'undefined' || !document.hidden,
  )
  useEffect(() => {
    const change = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  return visible
}
export function useSatelliteState() {
  const timeline = useTimeline()
  const historical = timeline?.clock.mode === 'historical'
  const selectedTime = historical ? timeline.clock.at : null
  const [enabled, toggle] = useLayerEnabled('satellites')
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [selected, select] = useState<string | null>(null)
  const [showTrack, setShowTrack] = useState(true)
  const [orbit, setOrbit] = useState<Orbit | null>(null)
  const [track, setTrack] = useState<GroundTrack | null>(null)
  const [trackError, setTrackError] = useState('')
  const [focusTarget, setFocusTarget] = useState<IntelligenceObject | null>(
    null,
  )
  const [now, setNow] = useState(Date.now)
  const [received, setReceived] = useState(0)
  const tabVisible = useTabVisible()
  const [workspaceVisible, setWorkspaceVisible] = useState(true)
  const activeTab = tabVisible && workspaceVisible
  const setSatelliteEnabled = timeline?.setSatelliteEnabled
  useEffect(() => {
    setSatelliteEnabled?.(enabled && activeTab)
    return () => setSatelliteEnabled?.(false)
  }, [enabled, activeTab, setSatelliteEnabled])
  const request = useRef<AbortController | null>(null)
  const load = useCallback(
    async (refresh = false) => {
      if (historical || !enabled || !activeTab || request.current) return
      const controller = new AbortController()
      request.current = controller
      setLoading(true)
      setError('')
      try {
        const next = await satelliteRequest(controller.signal, refresh)
        if (!controller.signal.aborted) {
          setSnapshot(next)
          setReceived(Date.now())
        }
      } catch (cause) {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Satellite API unavailable.',
          )
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
          setNow(Date.now())
        }
        if (request.current === controller) request.current = null
      }
    },
    [enabled, activeTab, historical],
  )
  useLiveLoading(
    enabled && activeTab,
    !!historical,
    load,
    () => {
      request.current?.abort()
      request.current = null
      setSnapshot(null)
      select(null)
      setTrack(null)
      setOrbit(null)
      setError('')
      setLoading(false)
    },
    7200000,
  )
  useEffect(() => {
    if (historical || !enabled || !activeTab) return
    const initial = setTimeout(() => {
      setNow(Date.now())
      void load()
    }, 0)
    const timer = setInterval(() => {
      setNow(Date.now())
      void load()
    }, 10000)
    return () => {
      clearTimeout(initial)
      clearInterval(timer)
      request.current?.abort()
      request.current = null
      setLoading(false)
    }
  }, [enabled, activeTab, load, historical])
  useEffect(() => {
    const focus = timeline?.history?.focus
    if (
      !historical ||
      !timeline?.history?.archive ||
      focus?.category !== 'satellite'
    )
      return
    // Run after the existing live-loader reset on this timeline transition.
    const timer = setTimeout(() => select(focus.object_id), 0)
    return () => clearTimeout(timer)
  }, [historical, timeline?.history])
  const total = historical ? timeline.predictions : (snapshot?.objects ?? [])
  // Simulated demo timestamps use a historical date; network age uses receipt time.
  const positionStale =
    !historical && (now - received > 30000 || now < received - 1000 || !!error)
  const visible =
    enabled && !positionStale
      ? total.filter((obj) => matchesSatellite(obj, query, category))
      : []
  const selection = total.find((obj) => obj.id === selected) ?? null
  const norad =
    !historical && enabled && visible.some((obj) => obj.id === selected)
      ? selection?.satellite?.norad_id
      : undefined
  useEffect(() => {
    if (!norad || !activeTab) return
    const controller = new AbortController()
    let pending = false
    const loadTrack = async () => {
      if (pending) return
      pending = true
      try {
        const [next, path] = await Promise.allSettled([
          trackRequest(norad, controller.signal),
          orbitRequest(norad, controller.signal),
        ])
        if (!controller.signal.aborted) {
          setTrack(next.status === 'fulfilled' ? next.value : null)
          setOrbit(path.status === 'fulfilled' ? path.value : null)
          setTrackError(
            next.status === 'fulfilled' && path.status === 'fulfilled'
              ? ''
              : 'Some trajectory predictions are unavailable.',
          )
        }
      } catch {
        if (!controller.signal.aborted) {
          setTrack(null)
          setOrbit(null)
          setTrackError('Ground-track prediction unavailable.')
        }
      } finally {
        pending = false
      }
    }
    void loadTrack()
    const timer = setInterval(() => void loadTrack(), 60000)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [norad, activeTab])
  return {
    setWorkspaceVisible: (value: boolean) => {
      setNow(Date.now())
      setWorkspaceVisible(value)
    },
    enabled,
    toggle: (value: boolean) => {
      toggle(value)
      setNow(Date.now())
      if (!value) select(null)
    },
    snapshot: historical
      ? {
          objects: total,
          total: total.length,
          source: {
            id: timeline.history?.demo ? 'demo-orbits' : 'celestrak',
            demo:
              timeline.history?.demo ||
              total.some((obj) => obj.metadata.demonstration === true),
            status: 'ready' as const,
            error: null,
            rejected_records: 0,
          },
          last_success_at: timeline.history?.retrieved_at ?? null,
          expires_at: null,
          stale: false,
        }
      : snapshot,
    loading,
    error,
    load,
    query,
    setQuery,
    category,
    setCategory,
    total,
    visible,
    predictionPending: enabled && activeTab && !!timeline?.predictionPending,
    selected,
    select,
    selection,
    now: selectedTime ?? now,
    positionStale,
    showTrack,
    setShowTrack,
    orbit: norad && activeTab && orbit?.norad_id === norad ? orbit : null,
    trackError,
    track:
      showTrack && norad && activeTab && track?.norad_id === norad
        ? track
        : null,
    focusTarget,
    focus: (obj: IntelligenceObject) => setFocusTarget({ ...obj }),
  }
}
type SatelliteState = ReturnType<typeof useSatelliteState>
export const SatelliteContext = createContext<SatelliteState | null>(null)
export const useSatellites = () => useContext(SatelliteContext)
