import { describe, expect, it } from 'vitest'
import { insertLocation, parseCoordinates, validLocation } from './locations'

describe('coordinate locations', () => {
  it.each([
    ['18.5204, 73.8567', 18.5204, 73.8567],
    [' -33.8688 , 151.2093 ', -33.8688, 151.2093],
    ['90, -180', 90, -180],
  ])('parses %s', (input, latitude, longitude) => {
    expect(parseCoordinates(input)).toMatchObject({ latitude, longitude })
  })
  it.each(['91, 10', '0, 181', '1,2,3', 'NaN, 0', '10 20', ''])(
    'rejects malformed or out-of-range input %s',
    (input) => {
      expect(parseCoordinates(input)).toBeNull()
    },
  )
  it('validates stored locations and deduplicates coordinates', () => {
    const item = parseCoordinates('18, 73')!
    expect(validLocation({ ...item, latitude: Infinity })).toBe(false)
    expect(insertLocation([item], { ...item, name: 'Pune' })).toHaveLength(1)
  })
})
