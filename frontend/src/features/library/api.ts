import type { IntelligenceObject } from '../intelligence/api'
import type { Region } from '../search/investigation'
import type { History } from '../timeline/model'

export type Identity = {
  category: 'aircraft' | 'satellite'
  source: string
  object_id: string
}
export type SavedRecord = {
  record_id: number
  kind: 'observation' | 'prediction' | 'synthetic'
  object: IntelligenceObject
  ingested_at: string
  fresh_until: string
  attribution: string
  saved: boolean
}
export type Watchlist = {
  id: string
  title: string
  entries: (Identity & { last_known: SavedRecord | null })[]
}
export type Investigation = {
  namespace?: 'live' | 'demo'
  id?: string
  title: string
  description: string
  notes: string
  identities: Identity[]
  record_ids: number[]
  region: Region | null
  revision: number
  created_at?: string
  modified_at?: string
}
export type StorageStatus = {
  error?: string
  path: string
  schema: number
  hours: number
  records: number
  elements: number
  bytes: number
  max_bytes: number
  max_records: number
  policy: string
}
export const identityOf = (o: IntelligenceObject): Identity => ({
  category: o.category as Identity['category'],
  source: o.source,
  object_id: o.satellite?.norad_id ?? o.aircraft?.icao24 ?? o.id,
})
export const identityKey = (o: Identity) =>
  `${o.category}/${o.source}/${o.object_id}`
export const permitted = (o: IntelligenceObject) =>
  ['adsblol', 'celestrak', 'demo-fixture', 'demo-orbits'].includes(o.source)
export async function libraryRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('X-Atlas-Library', '1')
  if (init.body) headers.set('Content-Type', 'application/json')
  const response = await fetch(`/api/v1/library${path}`, {
    ...init,
    headers,
    cache: 'no-store',
    signal: AbortSignal.any([
      ...(init.signal ? [init.signal] : []),
      AbortSignal.timeout(15000),
    ]),
  })
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      detail?: string
    } | null
    throw new Error(
      typeof body?.detail === 'string'
        ? body.detail
        : 'Local library unavailable.',
    )
  }
  const data: unknown = await response.json()
  if (
    path === '/status' ||
    path === '/retention' ||
    (path === '/history' && init.method === 'DELETE')
  ) {
    const status = data as Partial<StorageStatus> | null
    if (
      !status ||
      typeof status.path !== 'string' ||
      typeof status.policy !== 'string' ||
      [
        'hours',
        'records',
        'elements',
        'bytes',
        'max_bytes',
        'max_records',
      ].some((k) => !Number.isFinite(status[k as keyof StorageStatus]))
    )
      throw new Error('Invalid local storage status.')
  }
  return data as T
}
export async function savedHistory(path: string, signal?: AbortSignal) {
  return libraryRequest<History>(`/history?${path}`, { signal })
}
