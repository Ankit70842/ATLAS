import { describe, expect, it } from 'vitest'
import { apiTarget } from './dev'

describe('development API target', () => {
  it('uses the ATLAS local backend by default', () => {
    expect(apiTarget(undefined)).toBe('http://127.0.0.1:8001')
  })

  it('accepts an alternate HTTP(S) origin', () => {
    expect(apiTarget('http://localhost:8101/')).toBe('http://localhost:8101')
    expect(apiTarget('https://api.example.test')).toBe(
      'https://api.example.test',
    )
  })

  it.each([
    '',
    'invalid',
    'file:///tmp/api',
    'http://user:pass@localhost',
    'http://localhost/api',
    'http://localhost/?key=secret',
    'http://localhost/#fragment',
  ])('rejects invalid or unsafe target %s', (value) => {
    expect(() => apiTarget(value)).toThrow('ATLAS_API_TARGET')
  })
})
