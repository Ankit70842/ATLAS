// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { Event, type BingMapsImageryProvider, type Viewer } from 'cesium'
import { createImagery } from './imagery'
import { createIonAerial } from './ionAerial'
vi.mock('./ionAerial', async (original) => ({
  ...(await original<typeof import('./ionAerial')>()),
  createIonAerial: vi.fn(),
}))

const EventConstructor = window.Event

const mocks = vi.hoisted(() => ({
  options: [] as Record<string, unknown>[],
  providers: [] as { errorEvent: Event }[],
}))
vi.mock('cesium', async (original) => {
  const actual = await original<typeof import('cesium')>()
  class Provider {
    errorEvent = new actual.Event()
    constructor(options: Record<string, unknown>) {
      mocks.options.push(options)
      mocks.providers.push(this)
    }
  }
  return {
    ...actual,
    UrlTemplateImageryProvider: Provider,
    OpenStreetMapImageryProvider: Provider,
  }
})
afterEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
  vi.unstubAllEnvs()
  mocks.options.length = 0
  mocks.providers.length = 0
})
function setup(token?: string) {
  const tileLoadProgressEvent = new Event(),
    postRender = new Event()
  const layers: { show: boolean }[] = []
  const add = vi.fn(() => {
    const layer = { show: true }
    layers.push(layer)
    return layer
  })
  const remove = vi.fn((layer) => {
    layers.splice(layers.indexOf(layer), 1)
  })
  const report = vi.fn()
  const globe = { tileLoadProgressEvent, tilesLoaded: false }
  const scene = { globe, postRender, requestRender: vi.fn() }
  const controller = createImagery(
    {
      imageryLayers: { addImageryProvider: add, remove },
      scene,
    } as unknown as Pick<Viewer, 'imageryLayers' | 'scene'>,
    report,
    token,
  )
  return { controller, report, layers, globe, postRender, add, remove }
}
it('starts offline with local public-domain credit and releases online layers across switches', () => {
  const s = setup()
  s.controller.select('offline')
  expect(s.add).toHaveBeenCalledTimes(1)
  expect(mocks.options[0].url).toContain(
    '/cesium/Assets/Textures/NaturalEarthII/',
  )
  expect(String((mocks.options[0].credit as { html: string }).html)).toContain(
    'Made with Natural Earth',
  )
  s.controller.select('osm')
  expect(mocks.options[1]).toMatchObject({
    url: 'https://tile.openstreetmap.org/',
    maximumLevel: 19,
  })
  expect((mocks.options[1].credit as { html: string }).html).toContain(
    'openstreetmap.org/copyright',
  )
  expect(s.layers[0].show).toBe(true)
  expect(s.report).toHaveBeenLastCalledWith(
    expect.objectContaining({ phase: 'loading' }),
  )
  s.globe.tileLoadProgressEvent.raiseEvent(3)
  s.globe.tilesLoaded = true
  s.postRender.raiseEvent()
  expect(s.report).toHaveBeenLastCalledWith(
    expect.objectContaining({ active: 'osm', phase: 'ready' }),
  )
  s.controller.select('offline')
  expect(s.layers).toHaveLength(1)
  s.controller.select('osm')
  s.controller.select('osm')
  expect(s.add).toHaveBeenCalledTimes(3)
  s.controller.destroy()
  expect(s.layers).toHaveLength(0)
  expect(s.globe.tileLoadProgressEvent.numberOfListeners).toBe(0)
  expect(s.postRender.numberOfListeners).toBe(0)
  expect(
    mocks.providers.every((p) => p.errorEvent.numberOfListeners === 0),
  ).toBe(true)
})
it('removes failing tiles without retry, keeps offline Earth and requires explicit reselection', () => {
  const s = setup()
  s.controller.select('osm')
  const error = { retry: true }
  mocks.providers[1].errorEvent.raiseEvent(error)
  expect(error.retry).toBe(false)
  expect(s.layers).toHaveLength(1)
  expect(s.report).toHaveBeenLastCalledWith(
    expect.objectContaining({ phase: 'fallback', active: 'offline' }),
  )
  s.controller.select('osm')
  expect(s.add).toHaveBeenCalledTimes(2)
  s.controller.select('offline')
  s.controller.select('osm')
  expect(s.add).toHaveBeenCalledTimes(3)
  s.controller.destroy()
})
it('bounds hangs and ignores an ion provider that resolves after switching offline', async () => {
  vi.useFakeTimers()
  let resolve!: (provider: BingMapsImageryProvider) => void
  vi.mocked(createIonAerial).mockReturnValue(
    new Promise((r) => {
      resolve = r
    }),
  )
  const s = setup('public-token')
  s.controller.select('ion')
  await vi.advanceTimersByTimeAsync(12000)
  expect(s.report).toHaveBeenLastCalledWith(
    expect.objectContaining({ phase: 'fallback' }),
  )
  resolve({ errorEvent: new Event() } as BingMapsImageryProvider)
  await Promise.resolve()
  expect(s.add).toHaveBeenCalledTimes(1)
  s.controller.select('offline')
  s.controller.select('ion')
  s.controller.select('offline')
  resolve({ errorEvent: new Event() } as BingMapsImageryProvider)
  await Promise.resolve()
  expect(s.add).toHaveBeenCalledTimes(1)
  s.controller.destroy()
  expect(vi.getTimerCount()).toBe(0)
})
it('handles missing credentials, deployment policy and missing local assets honestly', () => {
  const s = setup()
  s.controller.select('ion')
  expect(s.report).toHaveBeenLastCalledWith(
    expect.objectContaining({
      active: 'offline',
      message: expect.stringContaining('token'),
    }),
  )
  vi.stubEnv('VITE_ATLAS_OSM_ENABLED', 'false')
  s.controller.select('osm')
  expect(s.add).toHaveBeenCalledTimes(1)
  const error = { retry: true }
  mocks.providers[0].errorEvent.raiseEvent(error)
  expect(error.retry).toBe(false)
  expect(s.report).toHaveBeenLastCalledWith(
    expect.objectContaining({
      message: expect.stringContaining('Local imagery unavailable'),
    }),
  )
  s.controller.destroy()
})

it('replaces session credentials, discards stale responses and forgets without retaining an online layer', async () => {
  let resolve!: (provider: BingMapsImageryProvider) => void
  vi.mocked(createIonAerial).mockReturnValue(
    new Promise((r) => {
      resolve = r
    }),
  )
  const s = setup('old-public-token')
  s.controller.select('ion')
  s.controller.configure('new-public-token')
  expect(createIonAerial).toHaveBeenCalledTimes(2)
  s.controller.configure('')
  resolve({ errorEvent: new Event() } as BingMapsImageryProvider)
  await Promise.resolve()
  expect(s.layers).toHaveLength(1)
  expect(s.report).toHaveBeenLastCalledWith(
    expect.objectContaining({ active: 'offline', phase: 'fallback' }),
  )
  s.controller.destroy()
})

it('falls back on browser disconnect and never reconnects automatically', () => {
  const s = setup()
  s.controller.select('osm')
  window.dispatchEvent(new EventConstructor('offline'))
  expect(s.layers).toHaveLength(1)
  expect(s.report).toHaveBeenLastCalledWith(
    expect.objectContaining({
      message: expect.stringContaining('went offline'),
    }),
  )
  window.dispatchEvent(new EventConstructor('online'))
  s.controller.select('osm')
  expect(s.add).toHaveBeenCalledTimes(2)
  s.controller.destroy()
})

it('does not treat local tile completion as successful ion initialization', async () => {
  vi.useFakeTimers()
  vi.mocked(createIonAerial).mockReturnValue(new Promise(() => {}))
  const s = setup('public-token')
  s.controller.select('ion')
  s.globe.tileLoadProgressEvent.raiseEvent(2)
  s.globe.tilesLoaded = true
  s.postRender.raiseEvent()
  expect(s.report).toHaveBeenLastCalledWith(
    expect.objectContaining({ phase: 'loading' }),
  )
  await vi.advanceTimersByTimeAsync(12000)
  expect(s.report).toHaveBeenLastCalledWith(
    expect.objectContaining({ phase: 'fallback' }),
  )
  s.controller.destroy()
})

it('recognizes cached local completion even when there was no positive queue-progress event', () => {
  const s = setup()
  s.controller.select('blue-marble')
  s.globe.tilesLoaded = true
  s.postRender.raiseEvent()
  expect(s.report).toHaveBeenLastCalledWith(
    expect.objectContaining({ active: 'blue-marble', phase: 'ready' }),
  )
  s.controller.destroy()
})

it('discards a failed hidden layer so it cannot be reused with missing tiles', () => {
  const s = setup()
  s.controller.select('osm')
  s.controller.select('offline')
  const error = { retry: true }
  mocks.providers[1].errorEvent.raiseEvent(error)
  expect(s.layers).toHaveLength(1)
  s.controller.select('osm')
  expect(s.add).toHaveBeenCalledTimes(3)
  s.controller.destroy()
})

it('adds explicitly selected EOX 2016 imagery with license credit and bounded detail', () => {
  const s = setup()
  s.controller.select('sentinel')
  expect(mocks.options[1]).toMatchObject({
    url: expect.stringContaining('s2cloudless_3857/default/g/'),
    maximumLevel: 14,
    enablePickFeatures: false,
  })
  expect((mocks.options[1].credit as { html: string }).html).toContain(
    'Copernicus Sentinel data 2016',
  )
  expect((mocks.options[1].credit as { html: string }).html).toContain(
    'creativecommons.org/licenses/by/4.0/',
  )
  s.controller.select('offline')
  expect(s.layers).toHaveLength(1)
  expect(mocks.providers[1].errorEvent.numberOfListeners).toBe(0)
  s.controller.destroy()
})

it('loads the bundled NASA composite offline, credits it and falls back to Natural Earth on failure', () => {
  const s = setup()
  Object.defineProperty(navigator, 'onLine', {
    configurable: true,
    value: false,
  })
  try {
    s.controller.select('blue-marble')
    expect(mocks.options[1]).toMatchObject({
      url: '/imagery/blue-marble.png',
      maximumLevel: 0,
      tileWidth: 2048,
      tileHeight: 1024,
    })
    expect((mocks.options[1].credit as { html: string }).html).toContain(
      'NASA/Goddard',
    )
    mocks.providers[1].errorEvent.raiseEvent({ retry: true })
    expect(s.layers).toHaveLength(1)
    expect(s.layers[0].show).toBe(true)
    expect(s.report).toHaveBeenLastCalledWith(
      expect.objectContaining({ active: 'offline', phase: 'fallback' }),
    )
  } finally {
    s.controller.destroy()
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: true,
    })
  }
})
