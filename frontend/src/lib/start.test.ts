import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { whenApiAnswers } from './start'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

test('an API that answers quickly starts the app without the waiting message', async () => {
  const waiting = vi.fn()
  await whenApiAnswers(Promise.resolve(), waiting)
  await vi.advanceTimersByTimeAsync(60_000)

  expect(waiting).not.toHaveBeenCalled()
})

test('a sleeping API shows the message and the app starts when it wakes up', async () => {
  const waiting = vi.fn()
  const started = vi.fn()
  const api = new Promise<void>((resolve) => setTimeout(resolve, 50_000))
  void whenApiAnswers(api, waiting).then(started)

  await vi.advanceTimersByTimeAsync(3000)
  expect(waiting).toHaveBeenCalledOnce()
  expect(started).not.toHaveBeenCalled()

  await vi.advanceTimersByTimeAsync(47_000)
  expect(started).toHaveBeenCalledOnce()
})

test('an API that fails still starts the app', async () => {
  await expect(whenApiAnswers(Promise.reject(new Error('down')), vi.fn())).resolves.toBeUndefined()
})
