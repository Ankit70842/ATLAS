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
import { sameAircraftRegion } from '../globe/aircraftRegion'
import type { GeoPoint } from '../globe/types'
import { dataRequest } from './dataClient'
import {
  intelligenceRequest,
  type IntelligenceObject,
  type Snapshot,
} from './api'
import {
  aircraftKey,
  defaultFilters,
  matchesAircraft,
  retainedAircraft,
} from './aircraft'

const EMPTY_TRAIL: IntelligenceObject[] = []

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
  const cameraBusy = useRef(false)
  const regionRef = useRef<GeoPoint>({ latitude: 47, longitude: 8 })
  const [region, setRegion] = useState<GeoPoint>({ latitude: 47, longitude: 8 })
  const [candidate, setCandidate] = useState<GeoPoint | null>({
    latitude: 47,
    longitude: 8,
  })
  useEffect(() => {
    const listener = (event: Event) =>
      setCandidate((event as CustomEvent<GeoPoint | null>).detail)
    const movement = (event: Event) => {
      const detail = (
        event as CustomEvent<{ moving: boolean; following: boolean }>
      ).detail
      cameraBusy.current = detail.moving && !detail.following
    }
    window.addEventListener('atlas-aircraft-motion', movement)
    window.addEventListener('atlas-aircraft-region', listener)
    return () => {
      window.removeEventListener('atlas-aircraft-motion', movement)
      window.removeEventListener('atlas-aircraft-region', listener)
    }
  }, [])
  async function load(refresh = false) {
    if (historical || !enabled || request.current || cameraBusy.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    try {
      const result = await intelligenceRequest(
        controller.signal,
        refresh,
        '',
        regionRef.current,
      )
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
    240000,
    false,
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
  useEffect(() => {
    const focus = timeline?.history?.focus
    if (
      !historical ||
      !timeline?.history?.archive ||
      focus?.category !== 'aircraft'
    )
      return
    // Run after the existing live-loader reset on this timeline transition.
    const timer = setTimeout(
      () => select(`${focus.source}/${focus.object_id}`),
      0,
    )
    return () => clearTimeout(timer)
  }, [historical, timeline?.history])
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
  const [showTrail, setShowTrail] = useState(true)
  const [trail, setTrail] = useState<IntelligenceObject[]>([])
  const [trailError, setTrailError] = useState('')
  const trailIdentity = selection?.aircraft?.icao24
  const trailSource = selection?.source
  useEffect(() => {
    if (!enabled || !showTrail || !trailIdentity || !trailSource || historical)
      return
    const controller = new AbortController()
    void dataRequest(
      `/api/v1/intelligence/aircraft/${encodeURIComponent(trailSource)}/${encodeURIComponent(trailIdentity)}/trail`,
      { signal: controller.signal, cache: 'no-store' },
    )
      .then(async (r) => {
        if (!r.ok) throw new Error()
        const data = await r.json()
        if (
          !Array.isArray(data.points) ||
          data.points.length > 60 ||
          data.points.some(
            (o: IntelligenceObject) =>
              o.source !== trailSource ||
              o.aircraft?.icao24 !== trailIdentity ||
              !Number.isFinite(Date.parse(o.observed_at)) ||
              !Number.isFinite(o.latitude) ||
              !Number.isFinite(o.longitude),
          )
        )
          throw new Error()
        if (!controller.signal.aborted) {
          setTrail(data.points)
          setTrailError('')
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setTrailError('Recorded trail unavailable; no route inferred.')
      })
    return () => controller.abort()
  }, [
    enabled,
    showTrail,
    trailIdentity,
    trailSource,
    snapshot?.last_success_at,
    historical,
    selectedTime,
    timeline?.history,
  ])

  const historicalTrail = useMemo(
    () =>
      (timeline?.history?.observations ?? [])
        .map((v) => v.object)
        .filter(
          (v) =>
            v.source === trailSource &&
            v.aircraft?.icao24 === trailIdentity &&
            Date.parse(v.observed_at) <= (selectedTime ?? 0),
        )
        .sort((a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at))
        .slice(-60),
    [timeline?.history, trailSource, trailIdentity, selectedTime],
  )

  async function refreshRegion() {
    if (!candidate || historical || !enabled || request.current) return
    const changed = !sameAircraftRegion(regionRef.current, candidate)
    regionRef.current = candidate
    setRegion(candidate)
    // Do not render a different region while the new request is in flight.
    if (changed) setSnapshot(null)
    await load(true)
  }
  return {
    region,
    candidate,
    refreshRegion,
    showTrail,
    setShowTrail,
    trail:
      !enabled || !showTrail
        ? EMPTY_TRAIL
        : historical
          ? historicalTrail
          : trail.filter(
              (o) =>
                o.source === trailSource &&
                o.aircraft?.icao24 === trailIdentity,
            ),
    trailError: enabled && showTrail ? trailError : '',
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
