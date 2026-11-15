import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { Snapshot } from './api'
import {
  maritimeDefaults,
  maritimeRequest,
  matchesVessel,
  vesselRetained,
  vesselTrailRequest,
  type VesselTrail,
} from './maritime'

export function useMaritimeState() {
  const [enabled, setEnabled] = useState(false)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState(maritimeDefaults)
  const [selected, select] = useState<string | null>(null)
  const [showTrail, setShowTrail] = useState(false)
  const [trail, setTrail] = useState<VesselTrail | null>(null)
  const [trailError, setTrailError] = useState('')
  const [now, setNow] = useState(Date.now)
  const [tabVisible, setTabVisible] = useState(
    () => typeof document === 'undefined' || !document.hidden,
  )
  const [workspaceVisible, setWorkspaceVisible] = useState(true)
  const request = useRef<AbortController | null>(null)
  async function load(refresh = false) {
    if (!enabled || !tabVisible || request.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    try {
      const next = await maritimeRequest(controller.signal, refresh)
      if (!controller.signal.aborted) {
        setSnapshot(next)
        setNow(Date.now())
      }
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : 'Maritime API unavailable.',
        )
    } finally {
      if (!controller.signal.aborted) setLoading(false)
      if (request.current === controller) request.current = null
    }
  }
  useEffect(() => {
    const change = () => {
      setTabVisible(!document.hidden)
      setNow(Date.now())
      if (document.hidden) {
        request.current?.abort()
        request.current = null
        setLoading(false)
      }
    }
    document.addEventListener('visibilitychange', change)
    return () => {
      document.removeEventListener('visibilitychange', change)
      request.current?.abort()
    }
  }, [])
  useEffect(() => {
    if (!enabled || !tabVisible || !workspaceVisible) return
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [enabled, tabVisible, workspaceVisible])
  const total = useMemo(
    () =>
      (snapshot?.objects ?? []).filter((obj) =>
        vesselRetained(obj, snapshot?.source.demo ?? false, now),
      ),
    [snapshot, now],
  )
  const visible = useMemo(
    () => (enabled ? total.filter((obj) => matchesVessel(obj, filters)) : []),
    [enabled, total, filters],
  )
  const selection = total.find((obj) => obj.id === selected) ?? null
  const selectedVisible = visible.some((obj) => obj.id === selected)
  useEffect(() => {
    if (
      !enabled ||
      !showTrail ||
      !selected ||
      !selectedVisible ||
      !tabVisible ||
      !workspaceVisible
    )
      return
    const controller = new AbortController()
    void vesselTrailRequest(selected, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setTrail(next)
          setTrailError('')
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setTrail(null)
          setTrailError('Vessel history unavailable.')
        }
      })
    return () => controller.abort()
  }, [
    enabled,
    selected,
    selectedVisible,
    showTrail,
    tabVisible,
    workspaceVisible,
    snapshot,
  ])
  return {
    enabled,
    toggle: (value: boolean) => {
      request.current?.abort()
      request.current = null
      setLoading(false)
      setNow(Date.now())
      setEnabled(value)
      if (!value) {
        select(null)
        setTrail(null)
      }
    },
    snapshot,
    loading,
    error,
    load,
    filters,
    setFilters,
    selected,
    select,
    selection,
    now,
    total,
    visible,
    showTrail,
    setShowTrail,
    trailError,
    trailLoading:
      enabled &&
      showTrail &&
      selectedVisible &&
      tabVisible &&
      workspaceVisible &&
      (!trail || trail.mmsi !== selected) &&
      !trailError,
    trail:
      enabled &&
      showTrail &&
      selectedVisible &&
      tabVisible &&
      workspaceVisible &&
      trail?.mmsi === selected &&
      trail.source === snapshot?.source.id &&
      trail.demo === snapshot.source.demo
        ? trail
        : null,
    setWorkspaceVisible: (value: boolean) => {
      setNow(Date.now())
      setWorkspaceVisible(value)
    },
  }
}
type MaritimeState = ReturnType<typeof useMaritimeState>
export const MaritimeContext = createContext<MaritimeState | null>(null)
export const useMaritime = () => useContext(MaritimeContext)
