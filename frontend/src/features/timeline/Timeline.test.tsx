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
import { MaritimeProvider } from '../intelligence/MaritimeContext'
import { SatelliteProvider } from '../intelligence/SatelliteContext'
import { SeismicProvider } from '../intelligence/SeismicContext'
import { WeatherProvider } from '../intelligence/WeatherContext'
import { useAircraft } from '../intelligence/useAircraft'
import { useMaritime } from '../intelligence/useMaritime'
import { useSatellites } from '../intelligence/useSatellites'
import { useSeismic } from '../intelligence/useSeismic'
import { useWeather } from '../intelligence/useWeather'
import { InspectorContent } from '../inspector/Inspector'
import { aircraftFixture } from '../intelligence/aircraftFixture'
import { vesselFixture } from '../intelligence/vesselFixture'
import { satelliteFixture } from '../intelligence/satelliteFixture'
import { seismicFixture } from '../intelligence/seismicFixture'
import { aircraftKey } from '../intelligence/aircraft'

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
let maritime: NonNullable<ReturnType<typeof useMaritime>>
let satellites: NonNullable<ReturnType<typeof useSatellites>>
let seismic: NonNullable<ReturnType<typeof useSeismic>>
let weather: NonNullable<ReturnType<typeof useWeather>>
function Probe() {
  const timelineValue = useTimeline()!
  const aircraftValue = useAircraft()!
  const maritimeValue = useMaritime()!
  const satellitesValue = useSatellites()!
  const seismicValue = useSeismic()!
  const weatherValue = useWeather()!
  useEffect(() => {
    timeline = timelineValue
    aircraft = aircraftValue
    maritime = maritimeValue
    satellites = satellitesValue
    seismic = seismicValue
    weather = weatherValue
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
            <MaritimeProvider>
              <WeatherProvider>
                <SeismicProvider>
                  <Probe />
                </SeismicProvider>
              </WeatherProvider>
            </MaritimeProvider>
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

it('loads labelled history, preserves layer controls, selected-time values and gaps', async () => {
  await enter()
  await act(async () => {
    aircraft.toggle(true)
    maritime.toggle(true)
    seismic.toggle(true)
    weather.setEnabled(true)
    weather.setLocation({ name: 'Test', latitude: 47, longitude: 8 })
  })
  expect(host.textContent).toContain('DEMO historical · synthetic')
  expect(aircraft.visible).toHaveLength(1)
  expect(maritime.visible).toHaveLength(1)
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
  expect(maritime.visible).toHaveLength(0)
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
  expect(vi.getTimerCount()).toBe(0)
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
