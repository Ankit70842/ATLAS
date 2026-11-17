// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { ionConfiguration, localIonRequest } from './localIon'

afterEach(() => vi.unstubAllGlobals())
it('loads only configured state and a non-secret revision with same-origin no-store requests', async () => {
  const fetcher = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      configured: true,
      revision: 'revision-1',
      token: 'must-not-escape',
    }),
  })
  vi.stubGlobal('fetch', fetcher)
  expect(await ionConfiguration()).toEqual({
    configured: true,
    revision: 'revision-1',
  })
  expect(fetcher).toHaveBeenCalledWith(
    '/api/v1/local/ion/status',
    expect.objectContaining({
      method: 'POST',
      mode: 'same-origin',
      cache: 'no-store',
      headers: expect.objectContaining({ 'X-ATLAS-Local-Config': '1' }),
    }),
  )
})
it('does not reflect provider error bodies into exceptions', async () => {
  const json = vi.fn().mockResolvedValue({ detail: 'sensitive-key' })
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: false, status: 403, json }),
  )
  await expect(localIonRequest('endpoint/2')).rejects.toMatchObject({
    statusCode: 403,
    message: 'Local ion configuration request failed.',
  })
  expect(json).not.toHaveBeenCalled()
})
