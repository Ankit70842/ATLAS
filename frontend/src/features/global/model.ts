import type { WorldEvent } from '../events/model'
export type GlobalKind = 'airports' | 'ports' | 'hazards' | 'cameras' | 'events'
export type GlobalItem = {
  id: string
  name: string
  kind: GlobalKind
  latitude: number
  longitude: number
  detail: string
  source: string
  url: string
  viewAltitude?: number
  observed_at?: string
  country?: string | null
  country_method?: string
  city?: string
  icao?: string
  iata?: string
  operator?: string
  camera_type?: string
  availability?: string
  validated_at?: string
  event?: WorldEvent
}
export type GlobalSnapshot = {
  items: GlobalItem[]
  status: string
  matched?: number
  catalog_total?: number
  truncated?: boolean
  retrieved_at?: string
  last_success_at?: string | null
  stale?: boolean
  error?: string | null
  retry_after_seconds?: number
  area?: { latitude: number; longitude: number; span: number }
}
export const globalNames: Record<GlobalKind, string> = {
  airports: 'Airports',
  ports: 'Ports',
  hazards: 'Natural hazards',
  cameras: 'Public cameras',
  events: 'World events',
}
export const globalColors: Record<GlobalKind, string> = {
  airports: '#9cc9ff',
  ports: '#74ddc2',
  hazards: '#ffb568',
  cameras: '#c2b4e8',
  events: '#a8bfd5',
}
export function safeSourceUrl(url: string): string | undefined {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password)
      return
    if (
      [
        'ourairports.com',
        'www.naturalearthdata.com',
        'eonet.gsfc.nasa.gov',
        'www.nps.gov',
        'www.geonet.org.nz',
        'www.trafficwatchni.com',
        'www.data.jma.go.jp',
      ].includes(parsed.hostname)
    )
      return parsed.href
  } catch {
    /* Untrusted provider link omitted. */
  }
}
