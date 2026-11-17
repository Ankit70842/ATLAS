// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { BingMapsImageryProvider, Credit } from 'cesium'
import { createIonAerial, ionFailureMessage } from './ionAerial'
import { localIonRequest } from './localIon'
vi.mock('./localIon', () => ({ localIonRequest: vi.fn() }))

afterEach(() => vi.restoreAllMocks())
it('shows actionable failures without disclosing service error text or tokens', () => {
  expect(
    ionFailureMessage({ statusCode: 401, message: 'sensitive-token' }),
  ).toContain('access rejected')
  expect(ionFailureMessage({ statusCode: 429 })).toContain('quota')
  expect(ionFailureMessage(new Error('sensitive-token'))).not.toContain(
    'sensitive-token',
  )
})
it('uses ion-issued Bing credentials over HTTPS and keeps both attribution chains', async () => {
  const endpoint = vi.mocked(localIonRequest).mockResolvedValue({
    type: 'IMAGERY',
    externalType: 'BING',
    options: {
      url: 'https://dev.virtualearth.net',
      key: 'issued-for-session',
      mapStyle: 'Aerial',
    },
    attributions: [{ html: 'ion credit', collapsible: false }],
  })
  const provider = {
    getTileCredits: () => [new Credit('imagery supplier')],
  } as unknown as BingMapsImageryProvider
  const factory = vi
    .spyOn(BingMapsImageryProvider, 'fromUrl')
    .mockResolvedValue(provider)
  await createIonAerial()
  expect(endpoint).toHaveBeenCalledWith(
    'endpoint/2',
    'POST',
    undefined,
    undefined,
  )
  expect(factory).toHaveBeenCalledWith(
    'https://dev.virtualearth.net',
    expect.objectContaining({
      key: 'issued-for-session',
      tileProtocol: 'https',
    }),
  )
  expect(provider.getTileCredits(1, 2, 3)?.map((c) => c.html)).toEqual([
    'ion credit',
    'imagery supplier',
  ])
})
it.each([401, 403, 429, 503])(
  'propagates service failure %s without retries or alternate credentials',
  async (statusCode) => {
    const request = vi.mocked(localIonRequest).mockRejectedValue({ statusCode })
    const factory = vi.spyOn(BingMapsImageryProvider, 'fromUrl')
    await expect(createIonAerial()).rejects.toEqual({
      statusCode,
    })
    expect(request).toHaveBeenCalledOnce()
    expect(factory).not.toHaveBeenCalled()
  },
)
it('rejects unsupported metadata without contacting another provider', async () => {
  vi.mocked(localIonRequest).mockResolvedValue({
    type: 'IMAGERY',
    externalType: 'OTHER',
  })
  const factory = vi.spyOn(BingMapsImageryProvider, 'fromUrl')
  await expect(createIonAerial()).rejects.toThrow('Unsupported')
  expect(factory).not.toHaveBeenCalled()
})

it('does not start Bing metadata requests when local provisioning finishes after cancellation', async () => {
  const controller = new AbortController()
  vi.mocked(localIonRequest).mockImplementation(async () => {
    controller.abort()
    return { type: 'IMAGERY', externalType: 'BING' }
  })
  const factory = vi.spyOn(BingMapsImageryProvider, 'fromUrl')
  await expect(createIonAerial(controller.signal)).rejects.toMatchObject({
    name: 'AbortError',
  })
  expect(factory).not.toHaveBeenCalled()
})
