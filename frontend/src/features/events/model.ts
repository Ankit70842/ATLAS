import { distanceKm, normalized } from '../global/explore'
import type { GlobalItem } from '../global/model'
export type WorldEvent = {
  id: string
  title: string
  summary: string | null
  category: string
  category_method: string
  provider: string
  publisher: string
  links: { url: string; label: string }[]
  published_at: string | null
  occurred_at: string | null
  occurrence_precision: string | null
  discovered_at: string | null
  updated_at: string | null
  location: { latitude: number; longitude: number } | null
  location_name: string | null
  country: string | null
  geo_precision: string
  geo_method: string
  verification: string
}
export type EventSnapshot = {
  items: WorldEvent[]
  status: string
  storage_error?: string | null
  providers: Record<
    string,
    {
      last_success_at: string | null
      stale: boolean
      error?: string | null
      retry_after_seconds: number
    }
  >
}
export const categories: Record<string, string> = {
  geopolitics: 'Geopolitics',
  security: 'Security',
  disasters: 'Natural disasters',
  transportation: 'Transportation',
  infrastructure: 'Infrastructure',
  other: 'Other events',
}
export const eventColors: Record<string, string> = {
  geopolitics: '#a8bfd5',
  security: '#d6a39f',
  disasters: '#d6bd91',
  transportation: '#9fc5bd',
  infrastructure: '#beb0d0',
  other: '#b8bdc3',
}
export const eventSymbols: Record<string, string> = {
  geopolitics: '◇',
  security: '△',
  disasters: '○',
  transportation: '↔',
  infrastructure: '□',
  other: '·',
}
export type EventFilters = {
  query: string
  category: string
  country: string
  provider: string
  hours: number
  basis: 'publication' | 'occurrence' | 'discovery'
  regional: boolean
}
export const defaultFilters: EventFilters = {
  query: '',
  category: 'all',
  country: 'all',
  provider: 'all',
  hours: 168,
  basis: 'discovery',
  regional: false,
}
export function eventTime(event: WorldEvent, basis: EventFilters['basis']) {
  return basis === 'publication'
    ? event.published_at
    : basis === 'occurrence'
      ? event.occurred_at
      : event.discovered_at
}
export function filterEvents(
  items: WorldEvent[],
  filters: EventFilters,
  now: number,
  area?: { latitude: number; longitude: number },
  start?: number,
) {
  const tokens = normalized(filters.query).split(/\s+/).filter(Boolean)
  return items
    .filter((e) => {
      const text = normalized(
        `${e.title} ${e.category} ${e.location_name ?? ''} ${e.country ?? ''} ${e.provider} ${e.publisher}`,
      )
      const time = eventTime(e, filters.basis)
      const at = time ? Date.parse(time) : NaN
      return (
        tokens.every((t) => text.includes(t)) &&
        (filters.category === 'all' || e.category === filters.category) &&
        (filters.country === 'all' || e.country === filters.country) &&
        (filters.provider === 'all' || e.provider === filters.provider) &&
        Number.isFinite(at) &&
        at <= now &&
        at >= (start ?? now - filters.hours * 3600000) &&
        (!filters.regional ||
          Boolean(
            e.location &&
            area &&
            e.geo_precision !== 'country centroid' &&
            distanceKm(e.location, area) <= 200,
          ))
      )
    })
    .sort(
      (a, b) =>
        Date.parse(eventTime(b, filters.basis)!) -
        Date.parse(eventTime(a, filters.basis)!),
    )
}
export function eventMarker(event: WorldEvent): GlobalItem | null {
  if (
    !event.location ||
    !Number.isFinite(event.location.latitude + event.location.longitude) ||
    Math.abs(event.location.latitude) > 90 ||
    Math.abs(event.location.longitude) > 180
  )
    return null
  return {
    id: event.id,
    name: event.title,
    kind: 'events',
    ...event.location,
    detail: `${categories[event.category]} · ${event.geo_precision}`,
    source: event.provider,
    url: event.links[0]?.url ?? '',
    country: event.country,
    event,
    viewAltitude:
      event.geo_precision === 'country centroid'
        ? 2500000
        : event.geo_precision === 'region reference'
          ? 900000
          : 200000,
  }
}
export function externalEventUrl(value: string): string | undefined {
  try {
    if (
      value.length > 2048 ||
      /[\s\\]/.test(value) ||
      Array.from(value).some((c) => c.charCodeAt(0) < 32)
    )
      return
    const url = new URL(value)
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      (url.port && !['80', '443'].includes(url.port))
    )
      return
    if (
      !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) ||
      /\.(local|localhost|internal|test|invalid)$/i.test(url.hostname)
    )
      return
    return url.href
  } catch {
    /* Invalid provider link is not opened. */
  }
}
