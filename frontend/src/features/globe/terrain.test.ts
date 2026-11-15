// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import {
  CesiumTerrainProvider,
  EllipsoidTerrainProvider,
  IonResource,
  Event,
  type Viewer,
} from 'cesium'
import { createTerrain } from './terrain'
vi.mock('cesium', async (original) => ({
  ...(await original<typeof import('cesium')>()),
  IonResource: { fromAssetId: vi.fn() },
  CesiumTerrainProvider: { fromUrl: vi.fn() },
}))
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})
function setup(token?: string) {
  const viewer = {
    terrainProvider: new EllipsoidTerrainProvider(),
    scene: { requestRender: vi.fn() },
  } as unknown as Pick<Viewer, 'terrainProvider' | 'scene'>
  const report = vi.fn()
  return { viewer, report, terrain: createTerrain(viewer, report, token) }
}
it('requires an explicit opt-in and token without touching the camera', () => {
  const s = setup()
  s.terrain.select(false)
  s.terrain.select(true)
  expect(IonResource.fromAssetId).not.toHaveBeenCalled()
  expect(s.viewer.terrainProvider).toBeInstanceOf(EllipsoidTerrainProvider)
  expect(s.report).toHaveBeenLastCalledWith(
    expect.stringContaining('token required'),
  )
  s.terrain.destroy()
})
it('retains ellipsoid on authentication failure and ignores stale completion after Offline', async () => {
  vi.mocked(IonResource.fromAssetId).mockRejectedValueOnce(new Error('401'))
  const s = setup('public-test-token')
  s.terrain.select(true)
  await vi.waitFor(() =>
    expect(s.report).toHaveBeenLastCalledWith(
      'Terrain unavailable · ellipsoid surface',
    ),
  )
  let resolve!: (p: IonResource) => void
  vi.mocked(IonResource.fromAssetId).mockReturnValueOnce(
    new Promise((r) => {
      resolve = r
    }),
  )
  s.terrain.select(true)
  s.terrain.select(false)
  resolve({} as IonResource)
  await Promise.resolve()
  expect(s.viewer.terrainProvider).toBeInstanceOf(EllipsoidTerrainProvider)
  s.terrain.destroy()
})
it('falls back on failed terrain tiles and releases listeners and the deadline', async () => {
  vi.useFakeTimers()
  const provider = { errorEvent: new Event() } as CesiumTerrainProvider
  vi.mocked(IonResource.fromAssetId).mockResolvedValue({} as IonResource)
  vi.mocked(CesiumTerrainProvider.fromUrl).mockResolvedValue(provider)
  const s = setup('public-test-token')
  s.terrain.select(true)
  await vi.advanceTimersByTimeAsync(0)
  expect(s.viewer.terrainProvider).toBe(provider)
  const error = { retry: true }
  provider.errorEvent.raiseEvent(error)
  expect(error.retry).toBe(false)
  expect(s.viewer.terrainProvider).toBeInstanceOf(EllipsoidTerrainProvider)
  expect(provider.errorEvent.numberOfListeners).toBe(0)
  s.terrain.destroy()
  expect(vi.getTimerCount()).toBe(0)
})
