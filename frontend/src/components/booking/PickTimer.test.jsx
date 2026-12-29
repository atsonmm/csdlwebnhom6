import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import PickTimer from './PickTimer'

const UNTIL = '2026-12-29T10:23:50+07:00'
const pass = (ms) => act(() => vi.advanceTimersByTimeAsync(ms))
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('onDone fires once per turn', async () => {
  const onDone = vi.fn()
  const ui = (deadline) => <PickTimer pickUntil={UNTIL} deadline={deadline} onDone={onDone} />
  const { rerender } = render(ui(Date.now() + 300000))
  expect(screen.getByRole('timer')).toHaveTextContent('05:00')
  await pass(299000)
  expect(onDone).not.toHaveBeenCalled()
  await pass(2000)
  await pass(2000)
  expect(onDone).toHaveBeenCalledTimes(1)
  rerender(ui(Date.now() + 500)) // vẫn hạn cũ (đang giữ vé, có người chờ): không hỏi lặp mãi
  await pass(5000)
  await pass(5000)
  expect(onDone).toHaveBeenCalledTimes(1)
})

test('changing the show date rebuilds the page: the clock keeps running, it does not restart at 5:00', async () => {
  const deadline = Date.now() + 300000
  const ui = (key) => <PickTimer key={key} pickUntil={UNTIL} deadline={deadline} onDone={() => {}} />
  const { rerender } = render(ui('suat-1'))
  await pass(60000)
  rerender(ui('suat-2'))
  expect(screen.getByRole('timer')).toHaveTextContent('04:00')
})
