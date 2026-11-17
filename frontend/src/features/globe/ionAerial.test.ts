// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { BingMapsImageryProvider, Credit, Resource } from 'cesium'
import { createIonAerial, ionFailureMessage } from './ionAerial'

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
  const endpoint = vi.spyOn(Resource.prototype, 'fetchJson').mockResolvedValue({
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
  await createIonAerial('public-session-token')
  expect((endpoint.mock.instances[0] as Resource).url).toContain(
    'https://api.cesium.com/v1/assets/2/endpoint',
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
    const request = vi
      .spyOn(Resource.prototype, 'fetchJson')
      .mockRejectedValue({ statusCode })
    const factory = vi.spyOn(BingMapsImageryProvider, 'fromUrl')
    await expect(createIonAerial('public-token')).rejects.toEqual({
      statusCode,
    })
    expect(request).toHaveBeenCalledOnce()
    expect(factory).not.toHaveBeenCalled()
  },
)
it('rejects unsupported metadata without contacting another provider', async () => {
  vi.spyOn(Resource.prototype, 'fetchJson').mockResolvedValue({
    type: 'IMAGERY',
    externalType: 'OTHER',
  })
  const factory = vi.spyOn(BingMapsImageryProvider, 'fromUrl')
  await expect(createIonAerial('public-token')).rejects.toThrow('Unsupported')
  expect(factory).not.toHaveBeenCalled()
})
