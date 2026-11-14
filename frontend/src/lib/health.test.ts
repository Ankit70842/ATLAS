import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkBackend } from './health'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('backend health contract', () => {
  it('accepts only a successful response with the expected JSON status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{"status":"ok"}')),
    )
    const result = await checkBackend(new AbortController().signal)
    expect(result.status).toBe('connected')
    expect(fetch).toHaveBeenCalledWith(
      '/api/health',
      expect.objectContaining({
        cache: 'no-store',
        signal: expect.any(AbortSignal),
      }),
    )
  })

  it.each([
    ['bad response', 503],
    ['{"status":"wrong"}', 200],
    ['null', 200],
    ['not JSON', 200],
  ])('rejects unhealthy or invalid responses: %s', async (body, status) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(body, { status })),
    )
    expect((await checkBackend(new AbortController().signal)).status).toBe(
      'disconnected',
    )
  })

  it('reports network failure without throwing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    expect(await checkBackend(new AbortController().signal)).toMatchObject({
      status: 'disconnected',
      reason: expect.stringContaining('unavailable'),
    })
  })

  it('aborts after five seconds and clears its timer', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url, { signal }: RequestInit) =>
          new Promise((_resolve, reject) => {
            signal?.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            )
          }),
      ),
    )
    const pending = checkBackend(new AbortController().signal)
    await vi.advanceTimersByTimeAsync(5000)
    expect(await pending).toEqual({
      status: 'disconnected',
      reason: 'Health check timed out after 5 seconds.',
    })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('propagates cancellation to the request and removes its deadline', async () => {
    vi.useFakeTimers()
    let requestSignal: AbortSignal | null | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url, { signal }: RequestInit) =>
          new Promise((_resolve, reject) => {
            requestSignal = signal
            signal?.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            )
          }),
      ),
    )
    const controller = new AbortController()
    const pending = checkBackend(controller.signal)
    controller.abort()
    await pending
    expect(requestSignal?.aborted).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })
})
