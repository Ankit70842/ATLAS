export type HealthResult =
  | { status: 'connected'; checkedAt: Date }
  | { status: 'disconnected'; reason: string }

export async function checkBackend(
  signal: AbortSignal,
  timeoutMs = 5000,
): Promise<HealthResult> {
  const controller = new AbortController()
  let timedOut = false
  const abort = () => controller.abort()
  signal.addEventListener('abort', abort, { once: true })
  if (signal.aborted) controller.abort()
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  try {
    const response = await fetch('/api/health', {
      signal: controller.signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    if (!response.ok)
      return {
        status: 'disconnected',
        reason: 'Backend did not return a successful health response.',
      }
    const body: unknown = await response.json()
    if (
      !body ||
      typeof body !== 'object' ||
      !('status' in body) ||
      body.status !== 'ok'
    )
      return {
        status: 'disconnected',
        reason: 'Backend returned an unexpected health response.',
      }
    return { status: 'connected', checkedAt: new Date() }
  } catch {
    return {
      status: 'disconnected',
      reason: timedOut
        ? 'Health check timed out after 5 seconds.'
        : 'Backend is unavailable. The workspace remains usable.',
    }
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abort)
  }
}
