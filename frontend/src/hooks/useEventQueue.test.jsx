import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { useEventQueue } from './useEventQueue'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const Q = { state: 'waiting', code: 'HC-000482', ahead: 5, aheadAtJoin: 9, pickUntil: null, serverNow: '2026-12-29T10:18:50+07:00', soldOut: false, pollAfter: 3 }
const ACTIVE = { ...Q, state: 'active', ahead: 0, pickUntil: '2026-12-29T10:23:50+07:00' }
const fail = (status) => Object.assign(new Error(`lỗi ${status}`), { status })
const calls = (m) => api.mock.calls.filter(([, o]) => (o?.method ?? 'GET') === m).length
const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms))
let answers

beforeEach(() => {
  vi.useFakeTimers()
  answers = []
  api.mockReset()
  api.mockImplementation(async () => {
    const a = answers.length > 1 ? answers.shift() : answers[0]
    if (a instanceof Error) throw a
    return a
  })
})
afterEach(() => vi.useRealTimers())

const start = async (...list) => {
  answers = list
  const h = renderHook(({ who }) => useEventQueue('su-kien', who), { initialProps: { who: 1 } })
  await wait(0)
  return h
}

test('joins once, then polls after pollAfter plus up to 1 second', async () => {
  const { result } = await start(Q)
  expect(api).toHaveBeenCalledWith('/events/su-kien/queue', { method: 'POST' })
  expect(result.current).toMatchObject({ status: 'waiting', queue: { ahead: 5 } })
  await wait(2900)
  expect(calls('GET')).toBe(0)
  await wait(1200)
  expect([calls('POST'), calls('GET')]).toEqual([1, 1])
})

test('straight in: active at once, no polling', async () => {
  const { result } = await start(ACTIVE)
  expect(result.current.status).toBe('active')
  await wait(60000)
  expect(calls('GET')).toBe(0)
})

test('turn comes: status "turn" until enter()', async () => {
  const { result } = await start(Q, ACTIVE)
  await wait(4100)
  expect(result.current.status).toBe('turn')
  act(() => result.current.enter())
  expect(result.current.status).toBe('active')
})

test('phone slept over 2 minutes: "none" is shown, not silently re-queued', async () => {
  const { result } = await start(Q, { ...Q, state: 'none', code: null })
  await wait(4100)
  expect(result.current.status).toBe('none')
  await wait(60000)
  expect([calls('POST'), calls('GET')]).toEqual([1, 1])
  answers = [Q]
  await act(() => result.current.join())
  expect(result.current.status).toBe('waiting')
})

test.each([0, 502, 503, 504])('error %i while waiting keeps the place on screen and retries after 5 seconds', async (status) => {
  const { result } = await start(Q, fail(status), { ...Q, ahead: 4 })
  await wait(4100)
  expect(result.current).toMatchObject({ status: 'waiting', queue: { ahead: 5 }, error: `lỗi ${status}` })
  await wait(5000)
  expect(result.current).toMatchObject({ status: 'waiting', queue: { ahead: 4 }, error: '' })
})

test.each([400, 401, 404, 409])('error %i stops with the message', async (status) => {
  const { result } = await start(fail(status))
  expect(result.current).toMatchObject({ status: 'closed', error: `lỗi ${status}` })
  await wait(60000)
  expect(api).toHaveBeenCalledTimes(1)
})

test('coming back to the tab asks right away', async () => {
  await start(Q)
  document.dispatchEvent(new Event('visibilitychange'))
  await wait(0)
  expect(calls('GET')).toBe(1)
})

test('leaving, signing out and unmounting stop the polling', async () => {
  const { result, rerender, unmount } = await start(Q)
  await act(() => result.current.leave())
  expect(api).toHaveBeenLastCalledWith('/events/su-kien/queue', { method: 'DELETE' })
  await wait(20000)
  expect(calls('GET')).toBe(0)
  rerender({ who: 2 }) // đổi tài khoản: vào hàng lại bằng tài khoản mới
  await wait(0)
  expect(calls('POST')).toBe(2)
  rerender({ who: null })
  await wait(20000)
  unmount()
  expect(calls('GET')).toBe(0)
})

test('the deadline is fixed when the answer arrives, by server time, even if the client clock is 10 minutes fast', async () => {
  vi.setSystemTime(new Date('2026-12-29T03:28:50Z')) // giờ máy chủ thật: 03:18:50Z
  const { result } = await start(ACTIVE)
  expect(result.current.queue.deadline).toBe(Date.now() + 300000)
})

test('the phone reloads the page after a long sleep: says the place is lost instead of re-queueing silently', async () => {
  const first = await start(Q)
  first.unmount()
  api.mockClear()
  const { result } = await start({ ...Q, state: 'none', code: null })
  expect([calls('GET'), calls('POST')]).toEqual([1, 0])
  expect(result.current.status).toBe('none')
})

test('reload while waiting keeps the place; after leaving, coming back joins again', async () => {
  const first = await start(Q)
  first.unmount()
  const again = await start({ ...Q, ahead: 3 })
  expect(again.result.current).toMatchObject({ status: 'waiting', queue: { ahead: 3 } })
  await act(() => again.result.current.leave())
  again.unmount()
  api.mockClear()
  await start(Q)
  expect([calls('GET'), calls('POST')]).toEqual([0, 1])
})

test.each([[404, true], [410, true], [409, false]])('error %i: the event page is gone = %s', async (status, gone) => {
  const { result } = await start(fail(status))
  expect(result.current).toMatchObject({ status: 'closed', gone })
})
