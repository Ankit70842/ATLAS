import { expect, it } from 'vitest'
import {
  advance,
  eventsAt,
  observationsAt,
  seek,
  utc,
  type Clock,
  type History,
} from './model'
import { aircraftFixture } from '../intelligence/aircraftFixture'
import { vesselFixture } from '../intelligence/vesselFixture'
import { seismicFixture } from '../intelligence/seismicFixture'

const at = utc('2026-01-01T00:00:00Z')
const clock: Clock = {
  mode: 'historical',
  at,
  start: at,
  end: at + 10000,
  playing: true,
  speed: 1,
}
it('requires timezone and normalizes equivalent UTC instants', () => {
  expect(utc('2026-01-01T01:00:00+01:00')).toBe(at)
  expect(() => utc('2026-01-01T00:00:00')).toThrow()
  expect(() => utc('invalidZ')).toThrow()
})
it('seeks within bounds and pauses without changing range', () => {
  expect(seek(clock, at - 1)).toEqual({ ...clock, at, playing: false })
  expect(seek(clock, at + 20000).at).toBe(clock.end)
  expect(seek(clock, NaN)).toBe(clock)
})
it('advances using elapsed time and speeds; stops at boundary', () => {
  expect(advance({ ...clock, speed: 0.5 }, 1000).at).toBe(at + 500)
  expect(advance({ ...clock, speed: 2 }, 1000).at).toBe(at + 2000)
  expect(advance({ ...clock, at: clock.end - 1 }, 1000)).toMatchObject({
    at: clock.end,
    playing: false,
  })
  expect(advance({ ...clock, mode: 'live' }, 1000).at).toBe(at)
  expect(advance({ ...clock, playing: false }, 1000).at).toBe(at)
  expect(advance(clock, -1).at).toBe(at)
})
it('preserves ISO timestamp round trips during fractional playback and scrubbing', () => {
  for (const speed of [0.5, 1, 2]) {
    const next = advance({ ...clock, speed }, 1000.317)
    expect(utc(new Date(next.at).toISOString())).toBe(next.at)
    expect(next.at).toBeGreaterThan(clock.at)
  }
  const scrubbed = seek(clock, at + 1250.75)
  expect(utc(new Date(scrubbed.at).toISOString())).toBe(scrubbed.at)
})
it('keeps observation gaps, source identity and out-of-order samples', () => {
  const history = {
    observations: [
      {
        object: {
          ...aircraftFixture,
          longitude: 10,
          observed_at: new Date(at + 60000).toISOString(),
        },
      },
      { object: aircraftFixture },
      { object: { ...aircraftFixture, source: 'another-source' } },
      {
        object: { ...vesselFixture, observed_at: aircraftFixture.observed_at },
      },
    ],
  } as History
  expect(observationsAt(history, 'aircraft', at + 60000)).toHaveLength(2)
  expect(observationsAt(history, 'aircraft', at + 60000)[0].longitude).toBe(10)
  expect(observationsAt(history, 'aircraft', at + 121000)).toHaveLength(0)
  expect(observationsAt(history, 'maritime', at + 120000)).toHaveLength(1)
  expect(observationsAt(history, 'maritime', at + 120001)).toHaveLength(0)
  expect(observationsAt(null, 'aircraft', at)).toEqual([])
  expect(observationsAt(history, 'aircraft', at - 1)).toEqual([])
})
it('uses a left-open, right-closed earthquake occurrence window', () => {
  const event = { ...seismicFixture, occurred_at: new Date(at).toISOString() }
  expect(eventsAt([event], at - 1, 60000)).toEqual([])
  expect(eventsAt([event], at, 60000)).toEqual([event])
  expect(eventsAt([event], at + 60000, 60000)).toEqual([])
})
