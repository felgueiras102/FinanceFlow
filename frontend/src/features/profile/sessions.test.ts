import { expect, test } from 'vitest'
import type { Session } from './api'
import { deviceName, isMobile, sortSessions, whenText } from './sessions'

test.each([
  ['Chrome em Windows', 'Chrome · Windows'],
  ['Safari em iOS', 'Safari · iOS'],
  ['Outro em Linux', 'Outro browser · Linux'],
  ['curl', 'curl'],
  ['Outro', 'Dispositivo desconhecido'],
])('deviceName(%s) → %s', (ua, name) => {
  expect(deviceName(ua)).toBe(name)
})

test('only phones and tablets get the phone icon', () => {
  expect(isMobile('Safari em iOS')).toBe(true)
  expect(isMobile('Chrome em Android')).toBe(true)
  expect(isMobile('Chrome em Windows')).toBe(false)
  expect(isMobile('curl')).toBe(false)
})

const NOW = new Date('2026-03-12T15:00:00Z')

test.each([
  ['2026-03-12T09:12:00Z', 'hoje às 09:12'],
  ['2026-03-11T18:40:00Z', 'ontem às 18:40'],
  ['2026-03-10T08:00:00Z', 'há 2 dias'],
  ['2026-03-04T08:00:00Z', '04 mar'],
  ['2025-12-20T08:00:00Z', '20 dez 2025'],
])('whenText(%s) in Lisbon → %s', (iso, text) => {
  expect(whenText(iso, 'pt-PT', 'Europe/Lisbon', NOW)).toBe(text)
})

test('the days are counted in the time zone of the profile', () => {
  // 23:30 em Lisboa é já o dia seguinte em Tóquio
  const now = new Date('2026-03-12T23:30:00Z')
  expect(whenText('2026-03-12T10:00:00Z', 'pt-PT', 'Europe/Lisbon', now)).toBe('hoje às 10:00')
  expect(whenText('2026-03-12T10:00:00Z', 'pt-PT', 'Asia/Tokyo', now)).toBe('ontem às 19:00')
})

test('the current session comes first, then the most recent', () => {
  const session = (id: string, lastSeenAt: string, current = false): Session => ({
    id,
    userAgent: 'Outro',
    createdAt: lastSeenAt,
    lastSeenAt,
    current,
  })
  const sorted = sortSessions([
    session('old', '2026-03-01T10:00:00Z'),
    session('this', '2026-03-05T10:00:00Z', true),
    session('recent', '2026-03-11T10:00:00Z'),
  ])
  expect(sorted.map((s) => s.id)).toEqual(['this', 'recent', 'old'])
})
