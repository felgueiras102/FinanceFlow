import { expect, test } from 'vitest'
import { previewOccurrences } from './previewOccurrences'

// Os mesmos casos do OccurrenceCalculatorTest do backend (#42).

test('monthly on the 31st falls back to the last day of shorter months', () => {
  expect(
    previewOccurrences({
      frequency: 'MONTHLY',
      intervalCount: 1,
      dayOfMonth: 31,
      startDate: '2027-01-31',
    }),
  ).toEqual(['2027-01-31', '2027-02-28', '2027-03-31'])
})

test('in a leap year February has the 29th', () => {
  expect(
    previewOccurrences({
      frequency: 'MONTHLY',
      intervalCount: 1,
      dayOfMonth: 31,
      startDate: '2028-01-31',
    }),
  ).toEqual(['2028-01-31', '2028-02-29', '2028-03-31'])
})

test('stops at the end date, which counts', () => {
  const rule = {
    frequency: 'MONTHLY',
    intervalCount: 1,
    dayOfMonth: 31,
    startDate: '2027-01-31',
  } as const
  expect(previewOccurrences({ ...rule, endDate: '2027-03-15' })).toEqual([
    '2027-01-31',
    '2027-02-28',
  ])
  expect(previewOccurrences({ ...rule, endDate: '2027-02-28' })).toEqual([
    '2027-01-31',
    '2027-02-28',
  ])
})

test('yearly on 29 February uses the 28th in common years', () => {
  expect(
    previewOccurrences({
      frequency: 'YEARLY',
      intervalCount: 1,
      dayOfMonth: 29,
      startDate: '2028-02-29',
    }),
  ).toEqual(['2028-02-29', '2029-02-28', '2030-02-28'])
})

test('weekly and daily count from the start, with the interval', () => {
  expect(
    previewOccurrences({ frequency: 'WEEKLY', intervalCount: 2, startDate: '2026-03-02' }),
  ).toEqual(['2026-03-02', '2026-03-16', '2026-03-30'])
  expect(
    previewOccurrences({ frequency: 'DAILY', intervalCount: 3, startDate: '2026-12-30' }),
  ).toEqual(['2026-12-30', '2027-01-02', '2027-01-05'])
})

test('every 2 months keeps the day', () => {
  expect(
    previewOccurrences({
      frequency: 'MONTHLY',
      intervalCount: 2,
      dayOfMonth: 31,
      startDate: '2027-01-31',
    }),
  ).toEqual(['2027-01-31', '2027-03-31', '2027-05-31'])
})

test('when the day is before the start, the first occurrence is in the next month (or year)', () => {
  expect(
    previewOccurrences({
      frequency: 'MONTHLY',
      intervalCount: 1,
      dayOfMonth: 10,
      startDate: '2026-03-20',
    }),
  ).toEqual(['2026-04-10', '2026-05-10', '2026-06-10'])
  expect(
    previewOccurrences({
      frequency: 'YEARLY',
      intervalCount: 1,
      dayOfMonth: 10,
      startDate: '2026-03-20',
    }),
  ).toEqual(['2027-03-10', '2028-03-10', '2029-03-10'])
})

test('without a day of the month, uses the day of the start date', () => {
  expect(
    previewOccurrences({
      frequency: 'MONTHLY',
      intervalCount: 1,
      dayOfMonth: null,
      startDate: '2026-01-30',
    }),
  ).toEqual(['2026-01-30', '2026-02-28', '2026-03-30'])
})

test('from skips the dates that already passed', () => {
  expect(
    previewOccurrences(
      { frequency: 'MONTHLY', intervalCount: 1, dayOfMonth: 15, startDate: '2026-01-15' },
      3,
      '2026-03-16',
    ),
  ).toEqual(['2026-04-15', '2026-05-15', '2026-06-15'])
})

test('an end before the start gives no dates', () => {
  expect(
    previewOccurrences({
      frequency: 'MONTHLY',
      intervalCount: 1,
      startDate: '2026-03-15',
      endDate: '2026-03-01',
    }),
  ).toEqual([])
})
