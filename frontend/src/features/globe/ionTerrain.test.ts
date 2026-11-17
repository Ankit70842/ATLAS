// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { CesiumTerrainProvider, Resource } from 'cesium'
import { createIonTerrain } from './ionTerrain'
import { localIonRequest } from './localIon'
vi.mock('./localIon', () => ({ localIonRequest: vi.fn() }))
afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})
it('uses provider-scoped terrain credentials and preserves attribution without the saved ion token', async () => {
  vi.mocked(localIonRequest).mockResolvedValue({
    type: 'TERRAIN',
    url: 'https://assets.ion.cesium.com/terrain/',
    accessToken: 'asset-only-key',
    attributions: [{ html: 'Terrain supplier' }],
  })
  const factory = vi
    .spyOn(CesiumTerrainProvider, 'fromUrl')
    .mockResolvedValue({} as CesiumTerrainProvider)
  await createIonTerrain()
  const resource = factory.mock.calls[0][0] as Resource
  expect(resource.url).toBe('https://assets.ion.cesium.com/terrain/')
  expect(resource.headers.Authorization).toBe('Bearer asset-only-key')
  expect(factory.mock.calls[0][1]?.credit).toMatchObject({
    html: 'Terrain supplier',
  })
  expect(resource.retryAttempts).toBe(1)
})
it('refreshes a provider-scoped terrain key only for an unauthorized tile, not rate limits', async () => {
  vi.mocked(localIonRequest).mockResolvedValue({
    type: 'TERRAIN',
    url: 'https://assets.ion.cesium.com/terrain/',
    accessToken: 'initial',
    attributions: [],
  })
  const factory = vi
    .spyOn(CesiumTerrainProvider, 'fromUrl')
    .mockResolvedValue({} as CesiumTerrainProvider)
  await createIonTerrain()
  const resource = factory.mock.calls[0][0] as Resource
  expect(
    await resource.retryCallback!(resource, { statusCode: 429 } as never),
  ).toBe(false)
  vi.mocked(localIonRequest).mockResolvedValue({
    url: resource.url,
    accessToken: 'renewed',
  })
  expect(
    await resource.retryCallback!(resource, { statusCode: 401 } as never),
  ).toBe(true)
  expect(resource.headers.Authorization).toBe('Bearer renewed')
})

it('never renews provider credentials after terrain is disabled, even while the browser is online', async () => {
  vi.mocked(localIonRequest).mockResolvedValue({
    type: 'TERRAIN',
    url: 'https://assets.ion.cesium.com/terrain/',
    accessToken: 'initial',
    attributions: [],
  })
  const factory = vi
    .spyOn(CesiumTerrainProvider, 'fromUrl')
    .mockResolvedValue({} as CesiumTerrainProvider)
  const controller = new AbortController()
  await createIonTerrain(controller.signal)
  const resource = factory.mock.calls[0][0] as Resource
  controller.abort()
  expect(
    await resource.retryCallback!(resource, { statusCode: 401 } as never),
  ).toBe(false)
  expect(localIonRequest).toHaveBeenCalledTimes(1)
})
