export type GlobalKind = 'airports' | 'ports' | 'hazards'
export type GlobalItem = {
  id: string
  name: string
  kind: GlobalKind
  latitude: number
  longitude: number
  detail: string
  source: string
  url: string
  observed_at?: string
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
}
export const globalColors: Record<GlobalKind, string> = {
  airports: '#9cc9ff',
  ports: '#74ddc2',
  hazards: '#ffb568',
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
      ].includes(parsed.hostname)
    )
      return parsed.href
  } catch {
    /* Untrusted provider link omitted. */
  }
}
