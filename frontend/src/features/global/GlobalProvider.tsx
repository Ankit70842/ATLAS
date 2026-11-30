import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { telemetryStore, validPoint } from '../globe/telemetry'
import { useDataMode } from '../intelligence/DataModeContext'
import type { Location } from '../search/locations'
import { GlobalContext } from './GlobalContext'
import {
  distanceKm,
  inArea,
  readExplorePreferences,
  type ExploreIndex,
} from './explore'
import type { GlobalItem, GlobalSnapshot } from './model'
import { useEvents } from '../events/useEvents'
import { eventMarker, type WorldEvent } from '../events/model'

export function GlobalProvider({ children }: { children: ReactNode }) {
  const mode = useDataMode()?.mode ?? 'offline'
  const [enabled, setEnabled] = useState(readExplorePreferences)
  const [index, setIndex] = useState<ExploreIndex>({
    items: [],
    cameras: [],
    places: [],
    retrieved_at: '',
  })
  const [indexStatus, setIndexStatus] = useState('Loading local catalog…')
  const [revision, setRevision] = useState(0)
  const [hazards, setHazards] = useState<GlobalSnapshot>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [focus, setFocus] = useState<GlobalItem | null>(null)
  const [context, setContext] = useState<Location | null>(null)
  const [area, setArea] = useState({ latitude: 47, longitude: 8 })
  const news = useEvents(enabled.events, area)
  const eventMarkers = useMemo(
    () =>
      news.filtered.map(eventMarker).filter((i): i is GlobalItem => i !== null),
    [news.filtered],
  )
  const [regionOnly, setRegionOnly] = useState(false)
  const [hazardCategory, setHazardCategory] = useState('all')
  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      try {
        const response = await fetch('/api/v1/global/index', {
          signal: controller.signal,
        })
        if (!response.ok) throw Error()
        const data = (await response.json()) as ExploreIndex
        if (
          !Array.isArray(data.items) ||
          !Array.isArray(data.cameras) ||
          !Array.isArray(data.places)
        )
          throw Error('Invalid local catalog')
        if (!controller.signal.aborted) {
          setIndex(data)
          setIndexStatus('Bundled reference catalog')
        }
      } catch {
        if (!controller.signal.aborted)
          setIndexStatus(
            'Local catalog unavailable. Retry enabled overlays / read cache.',
          )
      }
    })()
    return () => controller.abort()
  }, [revision])
  useEffect(() => {
    try {
      localStorage.setItem('atlas.explore.v1', JSON.stringify(enabled))
    } catch {
      /* Session-only when storage is unavailable. */
    }
  }, [enabled])
  useEffect(() => {
    if (!enabled.hazards) return
    const controller = new AbortController()
    void (async () => {
      setLoading(true)
      setError('')
      try {
        const response = await fetch('/api/v1/global/hazards', {
          signal: controller.signal,
          headers: { 'X-Atlas-Data-Mode': mode },
        })
        if (!response.ok) throw Error()
        const data = (await response.json()) as GlobalSnapshot
        if (!controller.signal.aborted) setHazards(data)
      } catch {
        if (!controller.signal.aborted)
          setError('NASA metadata unavailable; no replacement data.')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [enabled.hazards, mode, revision])
  const snapshots = useMemo(
    () => ({
      airports: {
        items: index.items.filter((i) => i.kind === 'airports'),
        status: indexStatus,
        retrieved_at: index.retrieved_at,
      },
      ports: {
        items: index.items.filter((i) => i.kind === 'ports'),
        status: indexStatus,
        retrieved_at: index.retrieved_at,
      },
      cameras: {
        items: index.items.filter((i) => i.kind === 'cameras'),
        status: 'Sourced camera mounts; stream status unverified',
      },
      hazards: hazards
        ? {
            ...hazards,
            stale: hazards.stale || Boolean(error) || mode === 'offline',
          }
        : undefined,
    }),
    [index, indexStatus, hazards, error, mode],
  )
  const available = useMemo(
    () => [
      ...index.items,
      ...(mode === 'demo' ? [] : (hazards?.items ?? [])),
      ...eventMarkers,
    ],
    [index, hazards, mode, eventMarkers],
  )
  const visible = useMemo(
    () =>
      available.filter(
        (i) =>
          enabled[i.kind] &&
          (!regionOnly || inArea(i, area)) &&
          (i.kind !== 'hazards' ||
            hazardCategory === 'all' ||
            i.detail.split(', ').includes(hazardCategory)),
      ),
    [available, enabled, regionOnly, area, hazardCategory],
  )
  const selection =
    available.find((i) => i.id === selected) ??
    (selected && news.selected ? eventMarker(news.selected) : null)
  return (
    <GlobalContext.Provider
      value={{
        news,
        openEvent: (event: WorldEvent, fly = false) => {
          news.select(event)
          const marker = eventMarker(event)
          setSelected(marker?.id ?? null)
          if (marker && fly) {
            setFocus({ ...marker })
            setArea(marker)
            setContext({
              name: `${event.location_name ?? event.title} (approximate)`,
              latitude: marker.latitude,
              longitude: marker.longitude,
            })
          }
          window.dispatchEvent(new Event('atlas-reference-selected'))
        },
        enabled,
        snapshots,
        loading: { hazards: loading },
        errors: { hazards: error },
        visible,
        selection,
        focus,
        area,
        catalog: index.items,
        cameras: index.cameras,
        places: index.places,
        indexStatus,
        context,
        regionOnly,
        hazardCategory,
        setRegionOnly,
        setHazardCategory,
        toggle: (kind, value) => setEnabled((s) => ({ ...s, [kind]: value })),
        loadArea: () => {
          const t = telemetryStore.getSnapshot()
          if (t.focus && validPoint(t.focus) && !t.moving && !t.following)
            setArea(t.focus)
        },
        refreshHazards: () => setRevision((s) => s + 1),
        select: (id) => {
          setSelected(id)
          news.select(id ? (news.items.find((e) => e.id === id) ?? null) : null)
        },
        locate: (item) => {
          news.select(item.event ?? null)
          setSelected(item.id)
          setEnabled((s) => ({ ...s, [item.kind]: true }))
          setContext((current) =>
            current && distanceKm(current, item) <= 200
              ? current
              : {
                  name: item.name,
                  latitude: item.latitude,
                  longitude: item.longitude,
                },
          )
          setArea({ latitude: item.latitude, longitude: item.longitude })
          setFocus({ ...item })
          window.dispatchEvent(new Event('atlas-reference-selected'))
        },
        explore: (point) => {
          news.select(null)
          setContext(point)
          setArea(point)
          setEnabled((s) => ({ ...s, airports: true }))
          setSelected(null)
        },
        returnToRegion: () => {
          if (context) {
            setFocus({
              id: 'overview',
              viewAltitude: 450000,
              kind: 'airports',
              detail: 'Regional overview',
              source: 'Selected location',
              url: '',
              ...context,
            })
            setSelected(null)
          }
        },
      }}
    >
      {children}
    </GlobalContext.Provider>
  )
}
