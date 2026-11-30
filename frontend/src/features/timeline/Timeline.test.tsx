// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '../../test/setup'
import { TimelineProvider } from './TimelineProvider'
import { TimelinePanel } from './TimelinePanel'
import { useTimeline, type Timeline } from './useTimeline'
import type { History } from './model'
import { AircraftProvider } from '../intelligence/AircraftContext'
import { SatelliteProvider } from '../intelligence/SatelliteContext'
import { SeismicProvider } from '../intelligence/SeismicContext'
import { WeatherProvider } from '../intelligence/WeatherContext'
import { useAircraft } from '../intelligence/useAircraft'
import { useSatellites } from '../intelligence/useSatellites'
import { useSeismic } from '../intelligence/useSeismic'
import { useWeather } from '../intelligence/useWeather'
import { InspectorContent } from '../inspector/Inspector'
import { aircraftFixture } from '../intelligence/aircraftFixture'
import { vesselFixture } from '../intelligence/vesselFixture'
import { satelliteFixture } from '../intelligence/satelliteFixture'
import { seismicFixture } from '../intelligence/seismicFixture'
import { aircraftKey } from '../intelligence/aircraft'
import { useInvestigation } from '../search/useInvestigation'
import { summarize, searchResults } from '../search/investigation'

const at = Date.parse(aircraftFixture.observed_at)
const history: History = {
  observations: [
    { kind: 'synthetic', object: aircraftFixture, ingested_at: null },
    {
      kind: 'synthetic',
      object: { ...vesselFixture, observed_at: aircraftFixture.observed_at },
      ingested_at: null,
    },
  ],
  events: [{ ...seismicFixture, occurred_at: aircraftFixture.observed_at }],
  weather: null,
  sources: [],
  retrieved_at: aircraftFixture.observed_at,
  start: aircraftFixture.observed_at,
  end: new Date(at + 15 * 60000).toISOString(),
  demo: true,
  truncated: false,
  catalog_note: 'Latest revisions',
}
let timeline: Timeline
let aircraft: NonNullable<ReturnType<typeof useAircraft>>
let satellites: NonNullable<ReturnType<typeof useSatellites>>
let seismic: NonNullable<ReturnType<typeof useSeismic>>
let weather: NonNullable<ReturnType<typeof useWeather>>
let investigation: ReturnType<typeof useInvestigation>
function Probe() {
  const investigationValue = useInvestigation()
  const timelineValue = useTimeline()!
  const aircraftValue = useAircraft()!
  const satellitesValue = useSatellites()!
  const seismicValue = useSeismic()!
  const weatherValue = useWeather()!
  useEffect(() => {
    timeline = timelineValue
    aircraft = aircraftValue
    satellites = satellitesValue
    seismic = seismicValue
    weather = weatherValue
    investigation = investigationValue
  })
  return (
    <>
      <TimelinePanel />
      <InspectorContent />
    </>
  )
}
let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
beforeEach(async () => {
  vi.useFakeTimers()
  vi.mocked(fetch).mockImplementation(
    async (url) =>
      ({
        ok: true,
        json: async () => {
          if (String(url).includes('/timeline/history')) return history
          const stamp = new URL(
            String(url),
            'http://localhost',
          ).searchParams.get('at')!
          return {
            at: stamp,
            objects: [
              {
                ...satelliteFixture,
                observed_at: stamp,
                satellite: {
                  ...satelliteFixture.satellite!,
                  propagated_at: stamp,
                },
              },
            ],
            failed: 0,
          }
        },
      }) as Response,
  )
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root.render(
      <TimelineProvider>
        <AircraftProvider>
          <SatelliteProvider>
            <WeatherProvider>
              <SeismicProvider>
                <Probe />
              </SeismicProvider>
            </WeatherProvider>
          </SatelliteProvider>
        </AircraftProvider>
      </TimelineProvider>,
    ),
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
})
async function enter() {
  await act(async () => timeline.load(true))
}

it('derives cross-layer regional counts, filters and search from the shared clock without filling historical gaps', async () => {
  const world = { south: -90, north: 90, west: -180, east: 180 }
  await enter()
  await act(async () => {
    aircraft.toggle(true)
    satellites.toggle(true)
    seismic.toggle(true)
  })
  await act(async () => vi.advanceTimersByTime(200))
  expect(summarize(investigation.rows, world, 'aircraft')).toEqual({
    total: 1,
    filtered: 1,
    visible: 1,
  })
  expect(searchResults(investigation.rows, 'demo101')[0]?.demo).toBe(true)
  expect(investigation.layers.map((layer) => layer.category)).toEqual([
    'aircraft',
    'satellite',
    'seismic',
    'weather',
  ])
  // Old retained vessel records are ignored by the active investigation surface.
  expect(searchResults(investigation.rows, vesselFixture.id)).toEqual([])
  expect(
    investigation.rows.find((r) => r.category === 'satellite'),
  ).toMatchObject({
    timeKind: 'prediction',
    timestamp: new Date(at).toISOString(),
    elementEpoch: satelliteFixture.satellite!.element_epoch,
  })
  await act(async () => {
    aircraft.setFilters({ ...aircraft.filters, callsign: 'absent' })
  })
  expect(summarize(investigation.rows, world, 'aircraft')).toEqual({
    total: 1,
    filtered: 0,
    visible: 0,
  })
  expect(summarize(investigation.rows, world, 'maritime')).toEqual({
    total: 0,
    filtered: 0,
    visible: 0,
  })
  await act(async () => timeline.seek(at + 5 * 60000))
  expect(
    investigation.rows.filter(
      (r) => r.category === 'aircraft' || r.category === 'maritime',
    ),
  ).toHaveLength(0)
  expect(
    investigation.rows.find((r) => r.category === 'seismic')?.timestamp,
  ).toBe(aircraftFixture.observed_at)
  expect(
    investigation.layers.find((l) => l.category === 'weather')?.status,
  ).toBe('Unavailable')
  expect(
    vi
      .mocked(fetch)
      .mock.calls.every(
        ([url]) =>
          !String(url).includes('refresh') &&
          !String(url).includes('weather/query'),
      ),
  ).toBe(true)
})

it('includes genuine synthetic weather validity only within its timestamped interval', async () => {
  const weatherHistory = {
    ...history,
    weather: {
      demo: true,
      status: 'ready',
      error: null,
      cache_expires_at: null,
      methodology: 'Synthetic model samples',
      attribution: 'Synthetic fixture',
      points: [
        {
          latitude: 47,
          longitude: 8,
          valid_at: history.start!,
          retrieved_at: history.start!,
          interval_seconds: 120,
          kind: 'model_current',
          source: 'synthetic-demo',
          temperature_c: 10,
          apparent_temperature_c: null,
          humidity_percent: null,
          wind_mps: null,
          wind_direction_deg: null,
          gust_mps: null,
          pressure_hpa: null,
          precipitation_mm: null,
          cloud_percent: null,
          condition_code: null,
        },
      ],
    },
  }
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => weatherHistory,
  } as Response)
  await enter()
  await act(async () => {
    weather.setEnabled(true)
    weather.setOverlay(true)
  })
  expect(
    investigation.rows.find((r) => r.category === 'weather'),
  ).toMatchObject({
    timeKind: 'model validity',
    visible: true,
    intervalSeconds: 120,
    demo: true,
  })
  await act(async () =>
    weather.inspectLocation({
      name: 'Retained sample',
      latitude: 47,
      longitude: 8,
    }),
  )
  expect(host.textContent).toContain('Weather · Retained sample')
  expect(host.textContent).toContain('10.0 °C')
  expect(fetch).toHaveBeenCalledTimes(1)
  await act(async () => timeline.seek(at + 120000))
  expect(investigation.rows.some((r) => r.category === 'weather')).toBe(false)
  expect(host.textContent).toContain('Weather unavailable')
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('loads labelled history, preserves layer controls, selected-time values and gaps', async () => {
  await enter()
  await act(async () => {
    aircraft.toggle(true)
    seismic.toggle(true)
    weather.setEnabled(true)
    weather.setLocation({ name: 'Test', latitude: 47, longitude: 8 })
  })
  expect(host.textContent).toContain('DEMO historical · synthetic')
  expect(aircraft.visible).toHaveLength(1)
  expect(seismic.visible).toHaveLength(1)
  expect(weather.points).toHaveLength(0)
  expect(weather.error).toContain('unavailable at selected time')
  await act(async () => aircraft.select(aircraftKey(aircraftFixture)))
  expect(host.textContent).toContain(
    `Historical selected UTC: ${new Date(at).toISOString()}`,
  )
  expect(host.textContent).toContain(aircraftFixture.observed_at)
  await act(async () => timeline.seek(at + 5 * 60000))
  expect(aircraft.visible).toHaveLength(0)
  expect(aircraft.selected).not.toBeNull()
  expect(host.textContent).toContain(
    'Selected entity has no data at the selected time',
  )
  await act(async () => timeline.seek(at))
  expect(aircraft.selection?.observed_at).toBe(aircraftFixture.observed_at)
  expect(fetch).toHaveBeenCalledTimes(1)
})
it('supports play, speed, pause, scrubbing, ranges and boundary stop', async () => {
  await enter()
  await act(async () => {
    timeline.speed(2)
    timeline.play()
  })
  await act(async () => vi.advanceTimersByTime(1000))
  expect(timeline.clock.at).toBe(at + 2000)
  await act(async () => timeline.seek(at + 5000))
  expect(timeline.clock.playing).toBe(false)
  await act(async () => timeline.range(at, at + 6000))
  await act(async () => timeline.play())
  await act(async () => vi.advanceTimersByTime(1000))
  expect(timeline.clock).toMatchObject({ at: at + 6000, playing: false })
  await act(async () => timeline.speed(99))
  expect(timeline.clock.speed).toBe(2)
  await act(async () => timeline.range(at - 1, at + 10000))
  expect(timeline.clock.start).toBe(at)
})
it('coalesces scrubs, propagates selected time and avoids live provider polling', async () => {
  await enter()
  await act(async () => satellites.toggle(true))
  expect(host.textContent).toContain(
    'Calculating satellite predictions at selected UTC',
  )
  await act(async () => {
    timeline.seek(at + 1000)
    timeline.seek(at + 2000)
  })
  await act(async () => vi.advanceTimersByTime(200))
  expect(satellites.visible[0]?.satellite?.propagated_at).toBe(
    new Date(at + 2000).toISOString(),
  )
  expect(fetch).toHaveBeenCalledTimes(2)
  await act(async () => vi.advanceTimersByTime(20000))
  expect(fetch).toHaveBeenCalledTimes(2)
  await act(async () => satellites.toggle(false))
  await act(async () => timeline.seek(at + 3000))
  await act(async () => vi.advanceTimersByTime(200))
  expect(fetch).toHaveBeenCalledTimes(2)
})
it('pauses on hidden tab, restores live behavior and cleans timers', async () => {
  await enter()
  await act(async () => timeline.play())
  await act(async () => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true,
    })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(timeline.clock.playing).toBe(false)
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    value: false,
  })
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await act(async () => timeline.live())
  expect(timeline.clock.mode).toBe('live')
  expect(host.textContent).toContain('Live/current mode')
  await act(async () => vi.advanceTimersByTime(30000))
  expect(vi.getTimerCount()).toBe(1) // Isolated visible UTC clock; playback timer is gone.
})
it('reports unavailable history without entering a fabricated range', async () => {
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => ({
      ...history,
      start: null,
      end: null,
      observations: [],
      events: [],
    }),
  } as Response)
  await act(async () => timeline.load(false))
  expect(timeline.clock.mode).toBe('live')
  expect(host.textContent).toContain('No retained history')
})

it('keeps history controls collapsed until requested and exposes compact scrub/play/speed after loading', async () => {
  expect(host.querySelector('.timeline-advanced')?.hasAttribute('open')).toBe(
    false,
  )
  expect(host.querySelector('.timeline-strip time')?.textContent).toContain(
    'UTC',
  )
  await enter()
  expect(
    host.querySelector('.timeline-strip [aria-label="Selected time"]'),
  ).not.toBeNull()
  expect(
    host.querySelector('.timeline-strip [aria-label="Playback speed"]'),
  ).not.toBeNull()
  expect(host.querySelector('.timeline-strip')?.textContent).toContain(
    'synthetic',
  )
  expect(vi.getTimerCount()).toBe(0)
})

it('restores saved aircraft selection, keeps archived satellite samples distinct and clears deleted history', async () => {
  const archived = {
    ...history,
    archive: true,
    observations: [history.observations[0]],
  }
  await act(async () => timeline.restore!(archived))
  await act(async () => aircraft.toggle(true))
  await act(async () => satellites.toggle(true))
  await act(async () => vi.advanceTimersByTime(300))
  expect(timeline.clock.mode).toBe('historical')
  expect(aircraft.selection?.id).toBe(aircraftFixture.id)
  expect(satellites.visible).toEqual([])
  expect(
    vi
      .mocked(fetch)
      .mock.calls.every(
        ([url]) => !String(url).includes('/timeline/satellites'),
      ),
  ).toBe(true)
  await act(async () =>
    window.dispatchEvent(new Event('atlas-library-cleared')),
  )
  expect(timeline.history).toBeNull()
  expect(timeline.clock.mode).toBe('live')
})
