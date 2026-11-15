export type Category =
  'aircraft' | 'satellite' | 'maritime' | 'seismic' | 'weather'
export interface IntelligenceObject {
  id: string
  category: Category
  name: string
  latitude: number
  longitude: number
  altitude: number | null
  observed_at: string
  source: string
  heading: number | null
  speed: number | null
  metadata: Record<string, unknown>
}
export interface SourceStatus {
  id: string
  demo: boolean
  status: 'unconfigured' | 'not_refreshed' | 'ready' | 'error'
  error: string | null
  rejected_records: number
}
export interface Snapshot {
  objects: IntelligenceObject[]
  source: SourceStatus
  last_success_at: string | null
  expires_at: string | null
  stale: boolean
  total: number
}

export async function intelligenceRequest(
  signal: AbortSignal,
  refresh = false,
): Promise<Snapshot> {
  const response = await fetch(
    `/api/v1/intelligence/${refresh ? 'refresh' : 'objects'}`,
    {
      method: refresh ? 'POST' : 'GET',
      signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    },
  )
  if (!response.ok)
    throw new Error(
      response.status === 429
        ? 'Refresh cooldown active. Try again later.'
        : 'Intelligence API unavailable.',
    )
  const body: unknown = await response.json()
  if (!body || typeof body !== 'object')
    throw new Error('Invalid intelligence response.')
  const data = body as Snapshot
  if (
    !Array.isArray(data.objects) ||
    typeof data.stale !== 'boolean' ||
    !Number.isInteger(data.total) ||
    !data.source ||
    typeof data.source.demo !== 'boolean' ||
    !['unconfigured', 'not_refreshed', 'ready', 'error'].includes(
      data.source.status,
    )
  ) {
    throw new Error('Invalid intelligence response.')
  }
  return data
}
