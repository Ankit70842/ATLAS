import { describe, expect, it } from 'vitest'
import { defaults, validatePreferences } from './preferences'

describe('preference validation', () => {
  it.each([
    null,
    undefined,
    [],
    'bad',
    123,
    { sidebar: 'invalid', motion: 'animate', density: 'tiny' },
  ])('uses safe defaults for unsupported values: %j', (value) => {
    expect(validatePreferences(value)).toEqual(defaults)
  })
  it('keeps supported values and discards unknown settings', () => {
    expect(
      validatePreferences({
        sidebar: 'compact',
        motion: 'reduce',
        density: 'compact',
        theme: 'fake',
      }),
    ).toEqual({
      sidebar: 'compact',
      motion: 'reduce',
      density: 'compact',
      imagery: 'blue-marble',
    })
  })
})

it('preserves opt-in imagery and defaults older stored preferences to the bundled composite', () => {
  expect(validatePreferences({ imagery: 'osm' }).imagery).toBe('osm')
  expect(validatePreferences({ imagery: 'ion' }).imagery).toBe('ion')
  expect(validatePreferences({ imagery: 'unknown' }).imagery).toBe(
    'blue-marble',
  )
})

it('preserves explicit Natural Earth and NASA choices', () => {
  expect(validatePreferences({ imagery: 'offline' }).imagery).toBe('offline')
  expect(validatePreferences({ imagery: 'blue-marble' }).imagery).toBe(
    'blue-marble',
  )
})
