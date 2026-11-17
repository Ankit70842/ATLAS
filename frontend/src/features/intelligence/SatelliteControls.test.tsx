// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '../../test/setup'
import { SatelliteProvider } from './SatelliteContext'
import { SatelliteControls } from './SatelliteControls'
import { SatelliteInspector } from '../inspector/SatelliteInspector'
import { satelliteFixture, satelliteSnapshot } from './satelliteFixture'
import {
  matchesSatellite,
  satelliteRequest,
  trackRequest,
  orbitRequest,
} from './satellites'
import { useSatellites } from './useSatellites'

let root: Root
let container: HTMLDivElement
let state: ReturnType<typeof useSatellites>
function Probe() {
  const current = useSatellites()
  useEffect(() => {
    state = current
  }, [current])
  return (
    <>
      <SatelliteControls />
      <SatelliteInspector />
    </>
  )
}
beforeEach(() => {
  vi.useFakeTimers()
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    value: false,
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  vi.mocked(fetch).mockImplementation(
    async (input) =>
      ({
        ok: true,
        json: async () =>
          String(input).endsWith('/track')
            ? {
                norad_id: '5',
                predicted: true,
                start_at: satelliteFixture.observed_at,
                points: [
                  { latitude: 0, longitude: 0 },
                  { latitude: 1, longitude: 1 },
                ],
              }
            : String(input).endsWith('/orbit')
              ? {
                  norad_id: '5',
                  predicted: true,
                  start_at: satelliteFixture.observed_at,
                  element_epoch: satelliteFixture.satellite!.element_epoch,
                  points: [0, 30].map((seconds) => ({
                    latitude: 20,
                    longitude: 170 + seconds * 0.01,
                    altitude: 500000,
                    at: new Date(
                      Date.parse(satelliteFixture.observed_at) + seconds * 1000,
                    ).toISOString(),
                  })),
                }
              : satelliteSnapshot,
      }) as Response,
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.useRealTimers()
})
async function mount() {
  await act(async () =>
    root.render(
      <SatelliteProvider>
        <Probe />
      </SatelliteProvider>,
    ),
  )
  await act(async () => state!.toggle(true))
  await act(async () => vi.advanceTimersByTimeAsync(1))
}
it('labels demo, filters locally by name/ID/category, updates selection and prediction time', async () => {
  await mount()
  expect(container.textContent).toContain('DEMO')
  expect(state!.visible).toHaveLength(1)
  const count = vi.mocked(fetch).mock.calls.length
  await act(async () => state!.setQuery('5'))
  expect(state!.visible).toHaveLength(1)
  await act(async () => state!.setQuery('missing'))
  expect(state!.visible).toHaveLength(0)
  expect(fetch).toHaveBeenCalledTimes(count)
  await act(async () => {
    state!.setQuery('')
    state!.select('norad-5')
  })
  expect(container.textContent).toContain('simulated UTC time')
  const next = structuredClone(satelliteSnapshot)
  next.objects[0].satellite!.propagated_at = '2020-10-13T05:00:10Z'
  next.objects[0].latitude = 21
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => next,
  } as Response)
  await act(async () => vi.advanceTimersByTimeAsync(10000))
  expect(container.textContent).toContain('2020-10-13T05:00:10Z')
  expect(state!.selection!.latitude).toBe(21)
  expect(state!.selected).toBe('norad-5')
  expect(matchesSatellite(satelliteFixture, 'demo', 'Stations')).toBe(false)
})
it('loads bounded selected tracks, clears on filter/selection/disable, and stops timers', async () => {
  await mount()
  await act(async () => {
    state!.select('norad-5')
    state!.setShowTrack(true)
  })
  expect(state!.track?.points).toHaveLength(2)
  expect(state!.orbit?.points).toHaveLength(2)
  const checkbox = Array.from(
    container.querySelectorAll<HTMLInputElement>('input[type=checkbox]'),
  ).find((input) =>
    input.parentElement?.textContent?.includes(
      'Predicted orbit and ground track',
    ),
  )
  expect(checkbox).toBeTruthy()
  await act(async () => checkbox!.click())
  expect(state!.showTrack).toBe(false)
  expect(state!.track).toBeNull()
  expect(state!.orbit?.points).toHaveLength(2)
  await act(async () => checkbox!.click())
  await act(async () => state!.setQuery('missing'))
  expect(state!.track).toBeNull()
  await act(async () => state!.setQuery(''))
  await act(async () => state!.select(null))
  expect(state!.track).toBeNull()
  await act(async () => state!.toggle(false))
  const count = vi.mocked(fetch).mock.calls.length
  await act(async () => vi.advanceTimersByTimeAsync(120000))
  expect(fetch).toHaveBeenCalledTimes(count)
  expect(state!.visible).toHaveLength(0)
})
it('pauses hidden tabs, cancels pending requests, and resumes once visible', async () => {
  await mount()
  Object.defineProperty(document, 'hidden', { configurable: true, value: true })
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  const count = vi.mocked(fetch).mock.calls.length
  await act(async () => vi.advanceTimersByTimeAsync(60000))
  expect(fetch).toHaveBeenCalledTimes(count)
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    value: false,
  })
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(fetch).toHaveBeenCalledTimes(count + 1)
  let signal: AbortSignal | undefined
  vi.mocked(fetch).mockImplementation((_url, options) => {
    signal = options?.signal as AbortSignal
    return new Promise(() => {})
  })
  await act(async () => {
    void state!.load()
  })
  await act(async () => state!.toggle(false))
  expect(signal!.aborted).toBe(true)
})
it('handles provider/API failure honestly and hides obsolete markers', async () => {
  await mount()
  vi.mocked(fetch).mockRejectedValue(new Error('Offline'))
  await act(async () => vi.advanceTimersByTimeAsync(10000))
  expect(container.textContent).toContain('Offline')
  expect(state!.visible).toHaveLength(0)
  expect(state!.total).toHaveLength(1)
})
it('validates orbital/track responses and reports API failures', async () => {
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => ({
      ...satelliteSnapshot,
      objects: [{ ...satelliteFixture, satellite: null }],
    }),
  } as Response)
  await expect(satelliteRequest(new AbortController().signal)).rejects.toThrow(
    'Invalid satellite',
  )
  vi.mocked(fetch).mockResolvedValue({ ok: false, status: 503 } as Response)
  await expect(trackRequest('5', new AbortController().signal)).rejects.toThrow(
    'unavailable',
  )
  await expect(
    trackRequest('../bad', new AbortController().signal),
  ).rejects.toThrow('Invalid NORAD')
})

it('pauses requests when the globe workspace is hidden and resumes on return', async () => {
  await mount()
  await act(async () => state!.setWorkspaceVisible(false))
  const count = vi.mocked(fetch).mock.calls.length
  await act(async () => vi.advanceTimersByTimeAsync(60000))
  expect(fetch).toHaveBeenCalledTimes(count)
  await act(async () => state!.setWorkspaceVisible(true))
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(fetch).toHaveBeenCalledTimes(count + 1)
})

it('hides obsolete positions while a resumed tab waits for its first fresh response', async () => {
  await mount()
  Object.defineProperty(document, 'hidden', { configurable: true, value: true })
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await act(async () => vi.advanceTimersByTimeAsync(60000))
  vi.mocked(fetch).mockImplementation(() => new Promise(() => {}))
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    value: false,
  })
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(state!.positionStale).toBe(true)
  expect(state!.visible).toHaveLength(0)
  expect(state!.total).toHaveLength(1)
})

it('rejects empty or unordered orbit samples and preserves independent surface predictions on orbit failure', async () => {
  vi.mocked(fetch).mockImplementation(
    async (input) =>
      ({
        ok: true,
        json: async () =>
          String(input).endsWith('/orbit')
            ? {
                norad_id: '5',
                predicted: true,
                start_at: satelliteFixture.observed_at,
                element_epoch: satelliteFixture.satellite!.element_epoch,
                points: [],
              }
            : String(input).endsWith('/track')
              ? {
                  norad_id: '5',
                  predicted: true,
                  start_at: satelliteFixture.observed_at,
                  points: [
                    { latitude: 0, longitude: 0 },
                    { latitude: 1, longitude: 1 },
                  ],
                }
              : satelliteSnapshot,
      }) as Response,
  )
  await expect(orbitRequest('5', new AbortController().signal)).rejects.toThrow(
    'Invalid orbit',
  )
  await mount()
  await act(async () => state!.select('norad-5'))
  expect(state!.orbit).toBeNull()
  expect(state!.track?.points).toHaveLength(2)
  expect(state!.trackError).toContain('Some trajectory predictions')
})
