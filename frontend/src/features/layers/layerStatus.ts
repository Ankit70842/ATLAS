import type { Snapshot } from '../intelligence/api'

export function sourceLabel(
  mode: string,
  enabled: boolean,
  loading: boolean,
  error: string,
  snapshot: Snapshot | null,
  now = Date.now(),
) {
  if (!enabled) return 'OFF'
  if (loading || snapshot?.source.error === 'aisstream_connecting')
    return 'LOADING'
  if (mode === 'offline') return 'OFFLINE'
  if (snapshot?.source.demo)
    return error || snapshot.source.status === 'error' ? 'ERROR · DEMO' : 'DEMO'
  if (snapshot?.source.error?.includes('cooldown')) return 'WAIT · REGIONAL'
  if (
    snapshot?.source.error?.includes('rate_limit') ||
    snapshot?.source.error === 'daily_quota'
  )
    return 'RATE LIMITED'
  if (snapshot?.source.status === 'not_refreshed') return 'REFRESH REGION'
  if (error || snapshot?.source.status === 'error')
    return snapshot?.last_success_at ? 'STALE · ERROR' : 'ERROR'
  if (snapshot?.source.status === 'unconfigured') return 'KEY REQUIRED'
  if (
    snapshot?.stale ||
    (snapshot?.expires_at && Date.parse(snapshot.expires_at) <= now)
  )
    return 'STALE'
  return snapshot?.source.status === 'ready' ? 'LIVE' : 'LOADING'
}
