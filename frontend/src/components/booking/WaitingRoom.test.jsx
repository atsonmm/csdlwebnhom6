import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { fixture } from '@/test/fixtures'
import { reviveEvent } from '@/utils/eventFormat'
import WaitingRoom from './WaitingRoom'

const event = reviveEvent(fixture('event-list-layout'))
const Q = { state: 'waiting', code: 'HC-000482', ahead: 37, aheadAtJoin: 97, pickUntil: null, serverNow: '2026-12-29T10:18:50+07:00', soldOut: false, pollAfter: 3 }
const open = (props) => {
  const fns = { onJoin: vi.fn(), onLeave: vi.fn(), onEnter: vi.fn() }
  render(<MemoryRouter><WaitingRoom event={event} show={event.shows[0]} status="waiting" queue={Q} error="" {...fns} {...props} /></MemoryRouter>)
  return fns
}
afterEach(() => vi.useRealTimers())

test('waiting: people ahead, progress, code, last update, and the way out', () => {
  const { onLeave } = open()
  expect(screen.getByRole('heading', { name: 'Bạn đang trong hàng chờ' })).toBeInTheDocument()
  expect(screen.getByText('37')).toBeInTheDocument()
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '62')
  expect(screen.getByText('HC-000482')).toBeInTheDocument()
  expect(screen.getByText('10:18:50')).toBeInTheDocument()
  const back = screen.getByRole('link', { name: 'Quay lại sự kiện' })
  expect(back).toHaveAttribute('href', `/su-kien/${event.slug}`)
  fireEvent.click(back)
  expect(onLeave).not.toHaveBeenCalled() // quay lại xem sự kiện: chỗ trong hàng còn 2 phút
  fireEvent.click(screen.getByRole('button', { name: 'Rời hàng chờ' }))
  expect(onLeave).toHaveBeenCalledTimes(1)
})

test('first in line, sold out and offline are said in words', () => {
  open({ queue: { ...Q, ahead: 0, aheadAtJoin: 0, soldOut: true }, error: 'mất mạng' })
  expect(screen.getByText('Bạn là người tiếp theo')).toBeInTheDocument()
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
  expect(screen.getByText('Vé hiện đã được giữ hết, có thể còn vé được trả lại.')).toBeInTheDocument()
  expect(screen.getByText(/Đang kết nối lại/)).toBeInTheDocument()
})

test('dropped from the line: queue again', () => {
  const { onJoin } = open({ status: 'none' })
  expect(screen.getByText('Bạn đã rời hàng chờ')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Xếp hàng lại' }))
  expect(onJoin).toHaveBeenCalledTimes(1)
})

test('sale closed while waiting: shows the reason', () => {
  open({ status: 'closed', error: 'Đã hết thời gian bán vé' })
  expect(screen.getByText('Đã hết thời gian bán vé')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Rời hàng chờ' })).toBeNull()
})

test.each(['wait', 'click'])('your turn: enters once (%s)', async (how) => {
  vi.useFakeTimers()
  const { onEnter } = open({ status: 'turn', queue: { ...Q, state: 'active', pickUntil: '2026-12-29T10:23:50+07:00', deadline: Date.now() + 300000 } })
  expect(screen.getByText('Đến lượt bạn rồi!')).toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveTextContent('05:00')
  await act(() => vi.advanceTimersByTimeAsync(2500))
  expect(onEnter).not.toHaveBeenCalled()
  if (how === 'click') fireEvent.click(screen.getByRole('button', { name: 'Chọn vé ngay' }))
  await act(() => vi.advanceTimersByTimeAsync(how === 'click' ? 0 : 600))
  expect(onEnter).toHaveBeenCalledTimes(1)
})

test('event cancelled while waiting: the way out is the home page, the event page no longer exists', () => {
  open({ status: 'closed', error: 'Sự kiện đã bị huỷ', gone: true })
  expect(screen.getByText('Sự kiện đã bị huỷ')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/')
})
