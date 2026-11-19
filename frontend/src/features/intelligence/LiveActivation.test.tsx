// @vitest-environment jsdom
import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import '../../test/setup'
import { DataModeProvider } from './DataModeProvider'
import { DataModeSelector } from './DataModeSelector'
import { AircraftProvider } from './AircraftContext'
import { SatelliteProvider } from './SatelliteContext'
import { SeismicProvider } from './SeismicContext'
import { WeatherProvider } from './WeatherContext'
import { LayerSummary } from '../layers/LayerSummary'
import { sourceLabel } from '../layers/layerStatus'
import { aircraftFixture } from './aircraftFixture'
import { satelliteFixture } from './satelliteFixture'
import { seismicFixture } from './seismicFixture'
import { useAircraft } from './useAircraft'
import { useWeather } from './useWeather'
import type { Snapshot } from './api'

afterEach(() => vi.useRealTimers())

it('keeps manually selected weather coordinates pinned until camera following is requested', async () => {
  vi.useFakeTimers()
  mockSources()
  const host = document.createElement('div'),
    root = createRoot(host)
  function Probe() {
    const weather = useWeather()!
    return (
      <>
        <span>
          {weather.location?.name}:{weather.location?.latitude}
        </span>
        <button
          onClick={() =>
            weather.setLocation({
              name: 'Selected location',
              latitude: 47.4,
              longitude: 8.5,
            })
          }
        >
          Pin weather
        </button>
        <button onClick={weather.followCamera}>Follow</button>
      </>
    )
  }
  try {
    await act(async () =>
      root.render(
        <DataModeProvider>
          <WeatherProvider>
            <Probe />
          </WeatherProvider>
        </DataModeProvider>,
      ),
    )
    await act(async () => host.querySelectorAll('button')[0].click())
    await act(async () =>
      window.dispatchEvent(
        new CustomEvent('atlas-focus', {
          detail: { latitude: 48, longitude: 9 },
        }),
      ),
    )
    expect(host.textContent).toContain('Selected location:47.4')
    await act(async () => host.querySelectorAll('button')[1].click())
    await act(async () =>
      window.dispatchEvent(
        new CustomEvent('atlas-focus', {
          detail: { latitude: 48, longitude: 9 },
        }),
      ),
    )
    expect(host.textContent).toContain('Camera focus:48')
  } finally {
    await act(async () => root.unmount())
  }
})

function mockSources() {
  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const url = String(input)
    const demo = new Headers(init?.headers).get('X-Atlas-Data-Mode') === 'demo'
    const satellite = url.includes('/satellites/')
    const seismic = url.includes('/seismic/')
    const objects = satellite
      ? [satelliteFixture]
      : [
          {
            ...aircraftFixture,
            source: demo ? 'demo-fixture' : 'adsblol',
            observed_at: new Date().toISOString(),
          },
        ]
    return {
      ok: true,
      json: async () => ({
        objects,
        events: [seismicFixture],
        window_days: 1,
        total: 1,
        matched: 1,
        source: {
          id: demo
            ? 'demo-fixture'
            : satellite
              ? 'celestrak'
              : seismic
                ? 'usgs'
                : 'adsblol',
          status: 'ready',
          demo,
          rejected_records: 0,
          error: null,
        },
        last_success_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 300000).toISOString(),
        stale: false,
        points: [],
        demo,
        status: 'empty',
        units: {},
      }),
    } as Response
  })
}

async function tick(ms = 1) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

it('automatically starts keyless layers, preserves mode preference, isolates demo and offline requests, and cleans timers in StrictMode', async () => {
  vi.useFakeTimers()
  mockSources()
  const host = document.createElement('div')
  const root = createRoot(host)
  try {
    await act(async () =>
      root.render(
        <StrictMode>
          <DataModeProvider>
            <AircraftProvider>
              <SatelliteProvider>
                <SeismicProvider>
                  <DataModeSelector />
                  <LayerSummary />
                </SeismicProvider>
              </SatelliteProvider>
            </AircraftProvider>
          </DataModeProvider>
        </StrictMode>,
      ),
    )
    await tick()
    const calls = () =>
      vi
        .mocked(fetch)
        .mock.calls.filter(([url]) => !String(url).includes('/api/v1/global/'))
    expect(
      calls().filter(
        ([url, init]) =>
          String(url).endsWith('/refresh') && init?.method === 'POST',
      ),
    ).toHaveLength(2)
    expect(
      calls().some(
        ([url, init]) =>
          String(url).includes('/seismic/refresh?days=1') &&
          init?.method === 'POST',
      ),
    ).toBe(true)
    expect(
      calls().every(
        ([, init]) =>
          new Headers(init?.headers).get('X-Atlas-Data-Mode') === 'live',
      ),
    ).toBe(true)
    expect(host.textContent).toContain('LIVE')
    expect(host.textContent).not.toContain('DEMO · synthetic fixtures')
    const change = async (value: string) => {
      await act(async () => {
        const select = host.querySelector('select')!
        select.value = value
        select.dispatchEvent(new Event('change', { bubbles: true }))
      })
      await tick()
    }
    await change('demo')
    expect(localStorage.getItem('atlas.dataMode.v1')).toBe('demo')
    expect(host.textContent).toContain('DEMO · synthetic fixtures')
    const before = calls().length
    await change('offline')
    expect(
      calls()
        .slice(before)
        .every(
          ([, init]) =>
            init?.method === 'GET' &&
            new Headers(init.headers).get('X-Atlas-Data-Mode') === 'offline',
        ),
    ).toBe(true)
    expect(host.textContent).toContain('OFFLINE')
    const offlineCalls = calls().length
    await tick(400000)
    // Satellite calculations can read the local cache, but no refresh is allowed.
    expect(
      calls()
        .slice(offlineCalls)
        .every(([, init]) => init?.method !== 'POST'),
    ).toBe(true)
    await act(async () => root.unmount())
    const stopped = calls().length
    await tick(8000000)
    expect(calls()).toHaveLength(stopped)
  } finally {
    await act(async () => root.unmount())
  }
})

it('debounces camera weather and aborts outdated requests when switching mode', async () => {
  vi.useFakeTimers()
  mockSources()
  const host = document.createElement('div')
  const root = createRoot(host)
  try {
    await act(async () =>
      root.render(
        <DataModeProvider>
          <WeatherProvider>
            <DataModeSelector />
            <LayerSummary />
          </WeatherProvider>
        </DataModeProvider>,
      ),
    )
    const focus = async (lat: number) =>
      act(async () => {
        window.dispatchEvent(
          new CustomEvent('atlas-focus', {
            detail: { latitude: lat, longitude: 8 },
          }),
        )
      })
    vi.mocked(fetch).mockClear() // Local catalog GET is independent of weather debounce.
    await focus(45)
    await tick(600)
    await focus(46)
    await tick(600)
    await focus(47)
    expect(fetch).not.toHaveBeenCalled()
    await tick(1200)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(
      JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)).latitude,
    ).toBe(47)
    const signal = vi.mocked(fetch).mock.calls[0][1]?.signal
    await act(async () => {
      const select = host.querySelector('select')!
      select.value = 'offline'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(signal?.aborted).toBe(true)
    await tick(1200)
    const init = vi.mocked(fetch).mock.lastCall?.[1]
    expect(new Headers(init?.headers).get('X-Atlas-Data-Mode')).toBe('offline')
  } finally {
    await act(async () => root.unmount())
  }
})

it('discards a late live aircraft response after switching to demo', async () => {
  vi.useFakeTimers()
  let finish: (value: Response) => void = () => {}
  vi.mocked(fetch).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  const host = document.createElement('div'),
    root = createRoot(host)
  function Details() {
    return <span>{useAircraft()?.snapshot?.source.id ?? 'No data'}</span>
  }
  try {
    await act(async () =>
      root.render(
        <DataModeProvider>
          <AircraftProvider>
            <DataModeSelector />
            <Details />
          </AircraftProvider>
        </DataModeProvider>,
      ),
    )
    await tick()
    mockSources()
    await act(async () => {
      const select = host.querySelector('select')!
      select.value = 'demo'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await tick()
    await act(async () =>
      finish({
        ok: true,
        json: async () => ({
          objects: [],
          source: { id: 'late-live', demo: false, status: 'ready' },
          total: 0,
          stale: false,
        }),
      } as Response),
    )
    expect(host.textContent).toContain('demo-fixture')
    expect(host.textContent).not.toContain('late-live')
  } finally {
    await act(async () => root.unmount())
  }
})

it('labels empty live success, failed stale data, synthetic data and offline honestly', () => {
  const snapshot = {
    source: {
      id: 'adsblol',
      demo: false,
      status: 'ready',
      error: null,
      rejected_records: 0,
    },
    objects: [],
    total: 0,
    stale: false,
    last_success_at: null,
    expires_at: null,
  } as Snapshot
  expect(sourceLabel('live', true, false, '', snapshot)).toBe('LIVE')
  expect(
    sourceLabel('live', true, false, 'failed', {
      ...snapshot,
      last_success_at: new Date().toISOString(),
    }),
  ).toBe('STALE · ERROR')
  expect(
    sourceLabel('demo', true, false, '', {
      ...snapshot,
      source: { ...snapshot.source, demo: true },
    }),
  ).toBe('DEMO')
  expect(sourceLabel('offline', true, false, '', snapshot)).toBe('OFFLINE')
})
