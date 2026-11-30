import { useEffect, useMemo, useState } from 'react'
import { useDataMode } from '../intelligence/DataModeContext'
import {
  defaultFilters,
  filterEvents,
  type EventFilters,
  type EventSnapshot,
  type WorldEvent,
} from './model'
export function useEvents(
  enabled: boolean,
  area: { latitude: number; longitude: number },
) {
  const mode = useDataMode()?.mode ?? 'offline'
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!enabled) return
    const timer = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [enabled])
  const [snapshot, setSnapshot] = useState<EventSnapshot>({
    items: [],
    providers: {},
    status: 'Not loaded',
  })
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0)
  const [filters, setFilters] = useState<EventFilters>(defaultFilters)
  const [selected, setSelected] = useState<WorldEvent | null>(null)
  const [clock, setClock] = useState<{ at: number; start: number } | null>(null)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let active = true
    const timeout = setTimeout(() => controller.abort(), 45000)
    void (async () => {
      setLoading(true)
      setError('')
      try {
        const response = await fetch(
          '/api/v1/events' + (mode === 'live' ? '/refresh' : ''),
          {
            method: mode === 'live' ? 'POST' : 'GET',
            headers: { 'X-Atlas-Data-Mode': mode },
            signal: controller.signal,
          },
        )
        if (!response.ok) throw Error('Event service unavailable')
        const data = (await response.json()) as EventSnapshot
        if (!Array.isArray(data.items) || !data.providers)
          throw Error('Invalid event response')
        if (active && !controller.signal.aborted) {
          setSnapshot(data)
          setNow(Date.now())
        }
      } catch {
        if (active && !controller.signal.aborted)
          setError('Event service unavailable. Retained metadata only.')
        else if (active)
          setError(
            'Event request cancelled or timed out. Retained metadata only.',
          )
      } finally {
        clearTimeout(timeout)
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
      controller.abort()
      clearTimeout(timeout)
    }
  }, [enabled, mode, revision])
  const items = mode === 'demo' ? [] : snapshot.items
  const filtered = useMemo(
    () =>
      filterEvents(
        mode === 'demo' ? [] : snapshot.items,
        filters,
        clock?.at ?? now,
        area,
        clock?.start,
      ),
    [snapshot.items, mode, filters, clock, area, now],
  )
  return {
    snapshot,
    items,
    filtered,
    filters,
    setFilters,
    selected: mode === 'demo' ? null : selected,
    select: setSelected,
    clock,
    setClock,
    loading,
    error,
    refresh: () => setRevision((n) => n + 1),
  }
}
export type EventsState = ReturnType<typeof useEvents>
