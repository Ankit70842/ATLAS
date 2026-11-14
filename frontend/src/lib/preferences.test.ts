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
    ).toEqual({ sidebar: 'compact', motion: 'reduce', density: 'compact' })
  })
})
