import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useHoldCountdown } from './useHoldCountdown'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('counts down from the SERVER clock even when the browser clock is 5 minutes off', () => {
  vi.setSystemTime(new Date('2026-11-11T10:05:00Z')) // đồng hồ trình duyệt lệch +5 phút
  // máy chủ: 10:00:01Z, hết hạn 10:15:00Z → còn 14:59
  const { result } = renderHook(() => useHoldCountdown('2026-11-11T17:15:00+07:00', '2026-11-11T17:00:01+07:00'))
  expect(result.current).toMatchObject({ minutes: 14, seconds: 59, done: false })
  act(() => vi.advanceTimersByTime(60_000))
  expect(result.current).toMatchObject({ minutes: 13, seconds: 59, done: false })
})

test('done as soon as the server says the hold is over', () => {
  vi.setSystemTime(new Date('2026-11-11T10:00:00Z'))
  const { result } = renderHook(() => useHoldCountdown('2026-11-11T17:00:03+07:00', '2026-11-11T17:00:00+07:00'))
  expect(result.current.done).toBe(false)
  act(() => vi.advanceTimersByTime(3_000))
  expect(result.current).toMatchObject({ minutes: 0, seconds: 0, done: true })
})

test('no hold yet → idle: zero and not done (the page must not bounce back while loading)', () => {
  const { result } = renderHook(() => useHoldCountdown(null, null))
  expect(result.current).toMatchObject({ minutes: 0, seconds: 0, done: false })
})
