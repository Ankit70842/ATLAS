// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '../../test/setup'
import { WeatherProvider } from './WeatherContext'
import { WeatherControls } from './WeatherControls'
import { InspectorContent } from '../inspector/Inspector'
import { WeatherLegend } from './WeatherLegend'
import { useWeather } from './useWeather'
import {
  weatherFreshness,
  weatherCondition,
  type WeatherResponse,
  requestWeather,
} from './weather'
export const weatherFixture: WeatherResponse = {
  demo: true,
  status: 'ready',
  error: null,
  cache_expires_at: '2026-01-01T00:10:00Z',
  methodology: 'Discrete model samples, no interpolation',
  attribution: 'Synthetic',
  points: [
    {
      latitude: 47,
      longitude: 8,
      valid_at: '2026-01-01T00:00:00Z',
      retrieved_at: '2026-01-01T00:00:00Z',
      kind: 'model_current',
      source: 'synthetic-demo',
      temperature_c: 12,
      apparent_temperature_c: 10,
      humidity_percent: 70,
      wind_mps: 4,
      wind_direction_deg: 225,
      gust_mps: null,
      pressure_hpa: 980,
      precipitation_mm: 0,
      cloud_percent: 40,
      condition_code: 2,
    },
  ],
}
let root: Root, container: HTMLDivElement, state: ReturnType<typeof useWeather>
function Probe() {
  const current = useWeather()
  useEffect(() => {
    state = current
  }, [current])
  return (
    <>
      <WeatherControls />
      <InspectorContent />
      <WeatherLegend />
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
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => weatherFixture,
  } as Response)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.useRealTimers()
})
async function mount() {
  await act(async () =>
    root.render(
      <WeatherProvider>
        <Probe />
      </WeatherProvider>,
    ),
  )
  await act(async () => {
    state!.setEnabled(true)
    state!.setLocation({ name: 'Test location', latitude: 47, longitude: 8 })
  })
  await act(async () => vi.advanceTimersByTimeAsync(1))
}
it('shows model units, missing values, demo and source age separately from cache; opacity is local', async () => {
  await mount()
  expect(container.textContent).toContain('12.0 °C')
  expect(container.textContent).toContain('Partly cloudy')
  expect(container.textContent).toContain('Not available')
  expect(container.textContent).toContain('DEMO — synthetic')
  expect(container.textContent).toContain('Stale model data')
  const calls = vi.mocked(fetch).mock.calls.length
  await act(async () => state!.setOpacity(0.2))
  expect(fetch).toHaveBeenCalledTimes(calls)
  expect(container.textContent).toContain('20%')
  await act(async () => state!.setOverlay(true))
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(state!.points).toHaveLength(1)
  expect(container.textContent).toContain('Temperature · °C')
  expect(
    JSON.parse(String(vi.mocked(fetch).mock.calls.at(-1)?.[1]?.body)).regional,
  ).toBe(true)
  await act(async () => state!.setEnabled(false))
  expect(state!.points).toHaveLength(0)
  await act(async () => vi.advanceTimersByTimeAsync(120000))
  expect(fetch).toHaveBeenCalledTimes(calls + 1)
})
it('handles empty/error/unconfigured responses without demo substitution', async () => {
  await mount()
  for (const status of ['empty', 'error', 'unconfigured'] as const) {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        ...weatherFixture,
        demo: false,
        status,
        points: [],
        error: status === 'error' ? 'Provider failure' : null,
      }),
    } as Response)
    await act(async () => {
      state!.setLocation({ name: status, latitude: 0, longitude: 0 })
    })
    await act(async () => vi.advanceTimersByTimeAsync(1))
    expect(state!.data?.status).toBe(status)
    expect(state!.data?.demo).toBe(false)
    expect(state!.points).toHaveLength(0)
  }
})
it('aborts superseded and disabled requests, pauses hidden work, and preserves loading and errors', async () => {
  let signal: AbortSignal | undefined
  vi.mocked(fetch).mockImplementation((_input, options) => {
    signal = options?.signal as AbortSignal
    return new Promise(() => {})
  })
  await mount()
  expect(container.textContent).toContain('Loading weather')
  const first = signal
  await act(async () =>
    state!.setLocation({ name: 'Next', latitude: 48, longitude: 9 }),
  )
  expect(first?.aborted).toBe(true)
  await act(async () => vi.advanceTimersByTimeAsync(1))
  await act(async () => state!.setEnabled(false))
  expect(signal?.aborted).toBe(true)
  vi.mocked(fetch).mockRejectedValue(new Error('Offline'))
  await act(async () => state!.setEnabled(true))
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(container.textContent).toContain('Offline')
  const calls = vi.mocked(fetch).mock.calls.length
  await act(async () => {
    Object.defineProperty(document, 'hidden', { value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await act(async () =>
    state!.setLocation({ name: 'Hidden', latitude: 0, longitude: 0 }),
  )
  await act(async () => vi.advanceTimersByTimeAsync(60000))
  expect(fetch).toHaveBeenCalledTimes(calls)
})
it('distinguishes source age, future time and unknown conditions; rejects invalid API data', async () => {
  const point = weatherFixture.points[0]
  expect(weatherFreshness(point, Date.parse(point.valid_at))).toContain(
    'Recent model',
  )
  expect(
    weatherFreshness(point, Date.parse(point.valid_at) - 3600000),
  ).toContain('Future')
  expect(weatherCondition(null)).toBe('Not available')
  expect(weatherCondition(4)).toContain('Unknown')
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => ({
      ...weatherFixture,
      points: [{ ...point, temperature_c: Infinity }],
    }),
  } as Response)
  await expect(
    requestWeather(47, 8, false, new AbortController().signal),
  ).rejects.toThrow('Invalid weather')
})
it('does not request again when hiding temperature samples and uses one location sample for the next location', async () => {
  await mount()
  await act(async () => state!.setOverlay(true))
  await act(async () => vi.advanceTimersByTimeAsync(1))
  const calls = vi.mocked(fetch).mock.calls.length
  await act(async () => state!.setOverlay(false))
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(fetch).toHaveBeenCalledTimes(calls)
  expect(state!.points).toHaveLength(0)
  await act(async () =>
    state!.setLocation({ name: 'Next', latitude: 20, longitude: 30 }),
  )
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(
    JSON.parse(String(vi.mocked(fetch).mock.calls.at(-1)?.[1]?.body)).regional,
  ).toBe(false)
})
it('recomputes source freshness immediately after a long hidden-tab pause', async () => {
  vi.setSystemTime(new Date('2026-01-01T00:15:00Z'))
  await mount()
  expect(container.textContent).toContain('Recent model data')
  await act(async () => {
    Object.defineProperty(document, 'hidden', { value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  vi.setSystemTime(new Date('2026-01-01T04:00:00Z'))
  await act(async () => {
    Object.defineProperty(document, 'hidden', { value: false })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(container.textContent).toContain('Stale model data')
})
