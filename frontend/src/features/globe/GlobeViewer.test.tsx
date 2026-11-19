import { GlobalContext, type GlobalState } from '../global/GlobalContext'
import type { GlobalItem } from '../global/model'
// @vitest-environment jsdom
import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '../../test/setup'
import { GlobeViewer } from './GlobeViewer'
import { createGlobe } from './engine'
import type { GlobeHandle, GlobeOptions } from './types'
import { telemetryStore } from './telemetry'
import { TrackingProvider, useTracking } from './TrackingContext'
import { AircraftContext } from '../intelligence/useAircraft'
import { aircraftFixture } from '../intelligence/aircraftFixture'
import type { ContextType } from 'react'

let root: Root
let container: HTMLDivElement
let handle: GlobeHandle
let options: GlobeOptions | undefined

it.each([
  'provider failure',
  'provider error snapshot',
  'hidden by filters',
  'expired observation',
])('stops follow and restores normal navigation on %s', async (reason) => {
  let tracking: ReturnType<typeof useTracking>
  function Probe() {
    tracking = useTracking()
    return null
  }
  const object = { ...aircraftFixture, observed_at: new Date().toISOString() }
  const state = {
    visible: [object],
    selection: object,
    selected: 'demo-fixture/demo-1',
    error: '',
    snapshot: { source: { demo: false } },
    now: Date.now(),
    trail: [],
    showTrail: false,
  } as unknown as NonNullable<ContextType<typeof AircraftContext>>
  handle.follow = vi.fn()
  const render = () =>
    root.render(
      <TrackingProvider>
        <AircraftContext.Provider value={{ ...state }}>
          <Probe />
          <GlobeViewer reducedMotion={true} />
        </AircraftContext.Provider>
      </TrackingProvider>,
    )
  await act(async () => render())
  await act(async () =>
    tracking!.start({
      kind: 'aircraft',
      key: state.selected!,
      perspective: 'above',
    }),
  )
  expect(handle.follow).toHaveBeenLastCalledWith(
    expect.objectContaining({ kind: 'aircraft' }),
    true,
  )
  if (reason === 'provider failure') state.error = 'Unavailable'
  else if (reason === 'provider error snapshot')
    state.snapshot!.source.status = 'error'
  else if (reason === 'hidden by filters') state.visible = []
  else state.now += 301000
  await act(async () => render())
  expect(tracking!.target).toBeNull()
  expect(handle.follow).toHaveBeenLastCalledWith(null, true)
  expect(tracking!.message).toContain('Follow stopped: aircraft')
})
beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  handle = { command: vi.fn(), locate: vi.fn(), destroy: vi.fn() }
  vi.mocked(createGlobe).mockImplementation(async (_element, next) => {
    options = next
    next.onStatus({ kind: 'ready' })
    return handle
  })
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllEnvs()
  vi.useRealTimers()
})
async function mount(reducedMotion = false) {
  await act(async () =>
    root.render(<GlobeViewer reducedMotion={reducedMotion} />),
  )
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}
async function click(label: string) {
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!
      .click(),
  )
}

it('cancels rectangle drawing with Escape without forwarding its default action to the reopened dialog', async () => {
  const selectRegion = vi.fn(),
    cancel = vi.fn()
  handle.selectRegion = selectRegion
  await act(async () =>
    root.render(
      <GlobeViewer
        reducedMotion={false}
        selectingRegion
        onCancelRegion={cancel}
      />,
    ),
  )
  expect(selectRegion).toHaveBeenCalledWith(expect.any(Function))
  const escape = new KeyboardEvent('keydown', {
    key: 'Escape',
    cancelable: true,
  })
  await act(async () => window.dispatchEvent(escape))
  expect(escape.defaultPrevented).toBe(true)
  expect(cancel).toHaveBeenCalledOnce()
  await act(async () =>
    root.render(
      <GlobeViewer
        reducedMotion={false}
        selectingRegion={false}
        onCancelRegion={cancel}
      />,
    ),
  )
  expect(selectRegion).toHaveBeenLastCalledWith(null)
})

it('initializes without a mandatory token and mounts through the engine boundary', async () => {
  vi.stubEnv('VITE_CESIUM_ION_TOKEN', 'ignored-build-token')
  await mount()
  expect(options?.ionRevision).toBe('')
  expect(container.querySelector('.globe-message')).toBeNull()
  expect(createGlobe).toHaveBeenCalledWith(
    container.querySelector('.cesium-host'),
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  )
})
it('shows loading while initialization is pending and disables camera controls', async () => {
  vi.mocked(createGlobe).mockImplementation(() => new Promise(() => {}))
  await mount()
  expect(container.textContent).toContain('Loading 3D Earth')
  expect(
    container.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')
      ?.disabled,
  ).toBe(true)
})

it('ends initialization with an error after the deadline and cancels pending work', async () => {
  vi.mocked(createGlobe).mockImplementation(async (_element, next) => {
    options = next
    return new Promise(() => {})
  })
  await mount()
  vi.useFakeTimers()
  // The lifecycle timer was created before switching clocks; remount under fake time.
  await act(async () => root.render(null))
  await act(async () => root.render(<GlobeViewer reducedMotion={false} />))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(15000)
  })
  expect(container.textContent).toContain('initialization timed out')
  expect(options?.signal.aborted).toBe(true)
})
it('handles initialization failures without crashing and supports manual retry', async () => {
  vi.mocked(createGlobe).mockRejectedValueOnce(new Error('WebGL unavailable'))
  await mount()
  expect(container.textContent).toContain('Globe unavailable')
  await act(async () => {
    Array.from(container.querySelectorAll('button'))
      .find((button) => button.textContent === 'Retry globe')!
      .click()
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  expect(container.querySelector('.globe-message')).toBeNull()
})
it('dispatches every camera control and applies reduced motion without rebuilding the viewer', async () => {
  await mount(true)
  for (const label of [
    'Zoom in',
    'Zoom out',
    'Home view',
    'Reset view over current location',
    'North-up orientation',
  ])
    await click(label)
  expect(vi.mocked(handle.command).mock.calls.map((call) => call[0])).toEqual([
    'zoom-in',
    'zoom-out',
    'home',
    'reset',
    'north',
  ])
  expect(vi.mocked(handle.command).mock.calls.every((call) => call[1])).toBe(
    true,
  )
  const count = vi.mocked(createGlobe).mock.calls.length
  await act(async () => root.render(<GlobeViewer reducedMotion={false} />))
  expect(createGlobe).toHaveBeenCalledTimes(count)
})
it('shows recoverable imagery warnings while keeping camera controls available', async () => {
  await mount()
  await act(async () =>
    options!.onStatus({ kind: 'warning', message: 'Basemap unavailable.' }),
  )
  expect(container.textContent).toContain('Basemap unavailable')
  expect(
    container.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')
      ?.disabled,
  ).toBe(false)
})
it('navigates to a selected location and preserves reduced motion', async () => {
  await mount(true)
  const location = { name: 'Pune', latitude: 18.5204, longitude: 73.8567 }
  await act(async () =>
    root.render(<GlobeViewer reducedMotion={true} location={location} />),
  )
  expect(handle.locate).toHaveBeenCalledWith(location, true)
})
it('aborts the lifecycle, destroys the renderer and clears telemetry on unmount', async () => {
  await mount()
  await act(async () =>
    options!.onTelemetry({
      cursor: { latitude: 1, longitude: 2 },
      camera: null,
    }),
  )
  await act(async () => root.render(null))
  expect(options!.signal.aborted).toBe(true)
  expect(handle.destroy).toHaveBeenCalledTimes(1)
  expect(telemetryStore.getSnapshot().cursor).toBeNull()
})
it('destroys a renderer that resolves after unmount instead of attaching it', async () => {
  let resolve: (handle: GlobeHandle) => void = () => {}
  vi.mocked(createGlobe).mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done
      }),
  )
  await mount()
  await act(async () => root.render(null))
  await act(async () => resolve(handle))
  expect(handle.destroy).toHaveBeenCalledTimes(1)
})
it('survives Strict Mode effect replay without leaving an active viewer after unmount', async () => {
  await act(async () =>
    root.render(
      <StrictMode>
        <GlobeViewer reducedMotion={false} />
      </StrictMode>,
    ),
  )
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  await act(async () => root.render(null))
  expect(options!.signal.aborted).toBe(true)
  expect(handle.destroy).toHaveBeenCalled()
})

it('switches basemaps without recreating the viewer or issuing camera commands', async () => {
  handle.imagery = vi.fn()
  await mount()
  const calls = vi.mocked(createGlobe).mock.calls.length
  await act(async () =>
    root.render(<GlobeViewer reducedMotion={false} imageryMode="osm" />),
  )
  expect(handle.imagery).toHaveBeenLastCalledWith('osm')
  expect(createGlobe).toHaveBeenCalledTimes(calls)
  expect(handle.command).not.toHaveBeenCalled()
  await act(async () =>
    options?.onImagery?.({
      active: 'offline',
      phase: 'fallback',
      message: 'Online tiles unavailable. Using offline Natural Earth.',
    }),
  )
  expect(
    container.querySelector('[aria-label="Basemap status"]')?.textContent,
  ).toContain('Online tiles unavailable')
  const retryButton = container.querySelector<HTMLButtonElement>(
    '.imagery-status button',
  )!
  expect(retryButton.textContent).toBe('Retry globe')
  await act(async () => retryButton.click())
  expect(handle.destroy).toHaveBeenCalled()
  expect(createGlobe).toHaveBeenCalledTimes(calls + 1)
})

it('changes terrain without replacing the viewer, flying the camera or losing the fallback status', async () => {
  handle.terrain = vi.fn()
  await mount()
  const calls = vi.mocked(createGlobe).mock.calls.length
  await act(async () =>
    root.render(<GlobeViewer reducedMotion={false} terrainEnabled />),
  )
  expect(handle.terrain).toHaveBeenLastCalledWith(true)
  await act(async () =>
    options?.onTerrain?.('Terrain unavailable · ellipsoid surface'),
  )
  expect(container.textContent).toContain(
    'Terrain unavailable · ellipsoid surface',
  )
  await act(async () =>
    root.render(<GlobeViewer reducedMotion={false} terrainEnabled={false} />),
  )
  expect(handle.terrain).toHaveBeenLastCalledWith(false)
  expect(createGlobe).toHaveBeenCalledTimes(calls)
  expect(handle.command).not.toHaveBeenCalled()
})

it('applies and forgets session credentials without recreating the viewer or moving its camera', async () => {
  handle.configureIon = vi.fn()
  await mount()
  const calls = vi.mocked(createGlobe).mock.calls.length
  await act(async () =>
    root.render(
      <GlobeViewer reducedMotion={false} ionRevision="public-session-token" />,
    ),
  )
  expect(handle.configureIon).toHaveBeenLastCalledWith('public-session-token')
  await act(async () =>
    root.render(<GlobeViewer reducedMotion={false} ionRevision="" />),
  )
  expect(handle.configureIon).toHaveBeenLastCalledWith('')
  expect(createGlobe).toHaveBeenCalledTimes(calls)
  expect(handle.command).not.toHaveBeenCalled()
})

it('waits for settled camera focus, cancels during motion/follow, and ignores sky views', async () => {
  await mount()
  vi.useFakeTimers()
  const regions: unknown[] = []
  const listener = (event: Event) => regions.push((event as CustomEvent).detail)
  window.addEventListener('atlas-aircraft-region', listener)
  const telemetry = (
    moving = false,
    following = false,
    focus: { latitude: number; longitude: number } | null = {
      latitude: 28.6,
      longitude: 77.2,
    },
  ) =>
    options!.onTelemetry({
      focus,
      camera: null,
      cursor: null,
      moving,
      following,
    })
  try {
    await act(async () => telemetry())
    await act(async () => vi.advanceTimersByTime(1000))
    expect(regions).toEqual([])
    await act(async () => telemetry(true))
    await act(async () => vi.advanceTimersByTime(2000))
    expect(regions).toEqual([null])
    await act(async () => telemetry())
    await act(async () => vi.advanceTimersByTime(1500))
    expect(regions.at(-1)).toEqual({ latitude: 29, longitude: 77 })
    await act(async () => telemetry(false, true))
    await act(async () => vi.advanceTimersByTime(2000))
    expect(regions.at(-1)).toBeNull()
    const count = regions.length
    await act(async () =>
      telemetry(false, true, { latitude: 40, longitude: -74 }),
    )
    await act(async () => vi.advanceTimersByTime(2000))
    expect(regions.length).toBe(count)
    await act(async () => telemetry(false, false, null))
    await act(async () => vi.advanceTimersByTime(1500))
    expect(regions.at(-1)).toBeNull()
  } finally {
    window.removeEventListener('atlas-aircraft-region', listener)
  }
})

it('inspects infrastructure without moving an active follow camera and returns to region explicitly', async () => {
  let tracking: ReturnType<typeof useTracking>
  function Probe() {
    tracking = useTracking()
    return null
  }
  const object = { ...aircraftFixture, observed_at: new Date().toISOString() }
  const aircraft = {
    visible: [object],
    selection: object,
    selected: 'demo-fixture/demo-1',
    error: '',
    snapshot: { source: { demo: true } },
    now: Date.now(),
    trail: [],
    showTrail: false,
    select: vi.fn(),
  } as unknown as NonNullable<ContextType<typeof AircraftContext>>
  const reference: GlobalItem = {
    id: 'airport:VIDP',
    kind: 'airports',
    name: 'Delhi',
    latitude: 28.55563,
    longitude: 77.09519,
    source: 'OurAirports',
    detail: 'VIDP',
    url: 'https://ourairports.com/airports/VIDP/',
  }
  let focus: GlobalItem | null = null
  handle.locate = vi.fn()
  const global = { visible: [reference], selection: reference, select: vi.fn() }
  const render = () =>
    root.render(
      <TrackingProvider>
        <AircraftContext.Provider value={aircraft}>
          <GlobalContext.Provider
            value={{ ...global, focus } as unknown as GlobalState}
          >
            <Probe />
            <GlobeViewer reducedMotion={true} />
          </GlobalContext.Provider>
        </AircraftContext.Provider>
      </TrackingProvider>,
    )
  await act(async () => render())
  await act(async () =>
    tracking!.start({
      kind: 'aircraft',
      key: aircraft.selected!,
      perspective: 'above',
    }),
  )
  focus = reference
  await act(async () => render())
  expect(tracking!.target?.kind).toBe('aircraft')
  expect(handle.locate).not.toHaveBeenCalled()
  await act(async () => options?.onDeselect?.())
  expect(global.select).toHaveBeenCalledWith(null)
  expect(aircraft.select).not.toHaveBeenCalled()
  focus = { ...reference, id: 'overview' }
  await act(async () => render())
  expect(tracking!.target).toBeNull()
  expect(handle.locate).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'overview' }),
    true,
  )
})
