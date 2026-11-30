import { dataRequest } from '../intelligence/dataClient'
import type { IntelligenceObject, SourceStatus } from '../intelligence/api'
import type { SeismicEvent } from '../intelligence/seismic'
import type { WeatherResponse } from '../intelligence/weather'

export type TemporalKind =
  'observation' | 'event' | 'model' | 'prediction' | 'synthetic'
export type Observation = {
  kind: TemporalKind
  object: IntelligenceObject
  ingested_at: string | null
}
export type History = {
  archive?: boolean
  focus?: { category: string; source: string; object_id: string }
  observations: Observation[]
  events: SeismicEvent[]
  weather: WeatherResponse | null
  sources: SourceStatus[]
  freshness?: {
    source: string
    last_success_at: string | null
    expires_at: string | null
    stale: boolean
  }[]
  retrieved_at: string
  start: string | null
  end: string | null
  demo: boolean
  truncated: boolean
  catalog_note: string
}
export type Clock = {
  mode: 'live' | 'historical'
  at: number
  start: number
  end: number
  playing: boolean
  speed: number
}
export function historySource(
  history: History | null,
  category: string,
): SourceStatus {
  const record = history?.observations.find(
    (v) => v.object.category === category,
  )
  const id =
    record?.object.source ??
    (category === 'seismic' ? history?.events[0]?.source : undefined) ??
    'none'
  const source = history?.sources.find((s) => s.id === id)
  return (
    source ?? {
      id,
      demo:
        history?.demo ||
        record?.kind === 'synthetic' ||
        id === 'synthetic-seismic',
      status: 'ready',
      error: null,
      rejected_records: 0,
    }
  )
}
export function historyFreshness(history: History | null, category: string) {
  const source = historySource(history, category)
  return history?.freshness?.find((s) => s.source === source.id)
}
export function utc(value: string) {
  if (!/(Z|[+-]\d{2}:\d{2})$/i.test(value)) throw new Error('Timezone required')
  const at = Date.parse(value)
  if (!Number.isFinite(at)) throw new Error('Invalid UTC timestamp')
  return at
}
export function seek(clock: Clock, at: number): Clock {
  if (!Number.isFinite(at)) return clock
  return {
    ...clock,
    mode: 'historical',
    at: Math.max(clock.start, Math.min(clock.end, Math.trunc(at))),
    playing: false,
  }
}
export function advance(clock: Clock, elapsed: number): Clock {
  if (!clock.playing || clock.mode === 'live') return clock
  const at = Math.min(
    clock.end,
    // ISO/Date timestamps carry whole milliseconds. Keep the shared clock at
    // that precision so valid satellite responses survive round-trip checks.
    Math.trunc(clock.at + Math.max(0, Math.min(elapsed, 2000)) * clock.speed),
  )
  return { ...clock, at, playing: at < clock.end }
}
// Last actually observed sample, never a synthesized/interpolated position.
// Exact source timestamps remain visible; gaps beyond the hold limit stay empty.
export function observationsAt(
  history: History | null,
  category: string,
  at: number,
) {
  const maxAge = category === 'aircraft' ? 60000 : 120000
  const latest = new Map<string, IntelligenceObject>()
  for (const { object: obj } of history?.observations ?? []) {
    const stamp = utc(obj.observed_at)
    if (obj.category !== category || stamp > at || at - stamp > maxAge) continue
    const key = `${obj.source}:${obj.aircraft?.icao24 ?? obj.id}`
    const old = latest.get(key)
    if (!old || utc(old.observed_at) < stamp) latest.set(key, obj)
  }
  return [...latest.values()]
}
export const eventsAt = (events: SeismicEvent[], at: number, window: number) =>
  events.filter(
    (event) =>
      utc(event.occurred_at) > at - window && utc(event.occurred_at) <= at,
  )

export async function historyRequest(
  demo: boolean,
  signal: AbortSignal,
): Promise<History> {
  const controller = new AbortController()
  const deadline = setTimeout(() => controller.abort(), 15000)
  try {
    const response = await dataRequest(
      `/api/v1/timeline/history?demo=${demo}`,
      {
        signal: AbortSignal.any([signal, controller.signal]),
        cache: 'no-store',
      },
    )
    if (!response.ok) throw new Error('Timeline history unavailable.')
    const data = (await response.json()) as History
    if (
      !Array.isArray(data.observations) ||
      data.observations.length > 5000 ||
      !Array.isArray(data.events) ||
      data.events.length > 1000 ||
      typeof data.demo !== 'boolean' ||
      (data.start && !Number.isFinite(utc(data.start))) ||
      (data.end && !Number.isFinite(utc(data.end)))
    )
      throw new Error('Invalid timeline response.')
    for (const { object: obj } of data.observations) {
      if (
        !obj ||
        !Number.isFinite(utc(obj.observed_at)) ||
        !Number.isFinite(obj.latitude) ||
        !Number.isFinite(obj.longitude) ||
        Math.abs(obj.latitude) > 90 ||
        Math.abs(obj.longitude) > 180
      )
        throw new Error('Invalid timeline observation.')
    }
    return data
  } finally {
    clearTimeout(deadline)
  }
}
