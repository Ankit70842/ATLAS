import { dataRequest } from './dataClient'
import { useDataMode } from './DataModeContext'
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
  const mode = useDataMode()?.mode
  const timeline = useTimeline()
  const historical = timeline?.clock.mode === 'historical'
  const selectedTime = historical ? timeline.clock.at : null
  const [enabled, setEnabled] = useLayerEnabled('maritime', false)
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
    if (historical || !enabled || !tabVisible || request.current) return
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
      if (request.current === controller) {
        setLoading(false)
        request.current = null
      }
    }
  }
  useLiveLoading(
    enabled && tabVisible && workspaceVisible,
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
    30000,
    true,
  )
  useEffect(() => {
    if (historical) {
      request.current?.abort()
    }
  }, [historical])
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
    if (historical || !enabled || !tabVisible || !workspaceVisible) return
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [enabled, tabVisible, workspaceVisible, historical])
  useEffect(() => {
    if (
      !mode ||
      !enabled ||
      mode !== 'live' ||
      historical ||
      !tabVisible ||
      !workspaceVisible
    )
      return
    return () => {
      void dataRequest('/api/v1/intelligence/maritime/stop', {
        method: 'POST',
        keepalive: true,
      }).catch(() => {})
    }
  }, [mode, enabled, historical, tabVisible, workspaceVisible])
  const total = useMemo(
    () =>
      selectedTime !== null
        ? observationsAt(timeline?.history ?? null, 'maritime', selectedTime)
        : (snapshot?.objects ?? []).filter((obj) =>
            vesselRetained(obj, snapshot?.source.demo ?? false, now),
          ),
    [snapshot, now, selectedTime, timeline?.history],
  )
  const visible = useMemo(
    () => (enabled ? total.filter((obj) => matchesVessel(obj, filters)) : []),
    [enabled, total, filters],
  )
  const selection = total.find((obj) => obj.id === selected) ?? null
  const selectedVisible = visible.some((obj) => obj.id === selected)
  useEffect(() => {
    if (
      historical ||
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
    historical,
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
    snapshot: historical
      ? {
          objects: total,
          total: total.length,
          source: historySource(timeline?.history ?? null, 'maritime'),
          last_success_at:
            historyFreshness(timeline?.history ?? null, 'maritime')
              ?.last_success_at ?? null,
          expires_at: null,
          stale:
            historyFreshness(timeline?.history ?? null, 'maritime')?.stale ??
            false,
        }
      : snapshot,
    loading: !historical && loading,
    error: historical ? '' : error,
    load,
    filters,
    setFilters,
    selected,
    select,
    selection,
    now: selectedTime ?? now,
    total,
    visible,
    showTrail,
    setShowTrail,
    trailError,
    trailLoading:
      !historical &&
      enabled &&
      showTrail &&
      selectedVisible &&
      tabVisible &&
      workspaceVisible &&
      (!trail || trail.mmsi !== selected) &&
      !trailError,
    trail: historical
      ? enabled && showTrail && selectedVisible
        ? {
            mmsi: selected!,
            source: selection?.source ?? 'none',
            demo: timeline?.history?.demo ?? false,
            generated_at: timeline!.history!.retrieved_at,
            points: (timeline?.history?.observations ?? [])
              .map((v) => v.object)
              .filter(
                (v) =>
                  v.category === 'maritime' &&
                  v.id === selected &&
                  Date.parse(v.observed_at) <= selectedTime! &&
                  Date.parse(v.observed_at) >= timeline!.clock.start,
              )
              .sort(
                (a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at),
              )
              .map(({ latitude, longitude, observed_at }) => ({
                latitude,
                longitude,
                observed_at,
              })),
          }
        : null
      : enabled &&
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
