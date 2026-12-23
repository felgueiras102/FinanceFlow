import { describe, expect, it } from 'vitest'
import { dateParam, pageParam, uuidParam } from './search-params'

describe('dateParam', () => {
  it('accepts only dates that exist', () => {
    expect(dateParam('2028-02-29')).toBe('2028-02-29')
    for (const value of [
      '2026-02-29',
      '2026-02-31',
      '2026-13-01',
      '0000-01-01',
      '2026-1-1',
      'x',
      '',
      null,
    ])
      expect(dateParam(value), String(value)).toBeUndefined()
  })
})

describe('pageParam', () => {
  it('falls back to the first page when the API would reject the number', () => {
    expect(pageParam('7')).toBe(7)
    expect(pageParam('1000000')).toBe(1_000_000)
    for (const value of ['1000001', '1e99', '0', '-1', '1.5', 'x', '', null])
      expect(pageParam(value), String(value)).toBe(1)
  })
})

describe('uuidParam', () => {
  it('ignores anything that is not a UUID', () => {
    const id = '0193f0a0-1c2d-7e3f-8a4b-5c6d7e8f9a01'
    expect(uuidParam(id)).toBe(id)
    for (const value of ['a1', id + '0', '', null])
      expect(uuidParam(value), String(value)).toBeUndefined()
  })
})
