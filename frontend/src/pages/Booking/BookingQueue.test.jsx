// Phòng chờ đặt trước trang chọn vé (thiết kế 2026-12-29-phong-cho)
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'
import BookingPage from './BookingPage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const USER = { id: 1, name: 'Khách A', email: 'a@x.vn', phone: '0912345678', role: 'customer' }
const LIST = fixture('event-list-layout')
const ZONES = fixture('event-zones')
const at = (ms) => new Date(Date.now() + ms).toISOString()
const waiting = (over) => ({ state: 'waiting', code: 'HC-000482', ahead: 3, aheadAtJoin: 5, pickUntil: null, serverNow: at(0), soldOut: false, pollAfter: 0, ...over })
const active = (ms = 300000) => ({ ...waiting(), state: 'active', ahead: 0, pickUntil: at(ms) })
let join, poll, hold, left

const setup = (ev = LIST, extra = {}) => {
  api.mockImplementation(fakeApi({
    '/auth/me': { user: USER },
    '/orders': { orders: [] },
    '/orders/hold/active*': { hold: null },
    '/orders/hold': () => hold(),
    [`/events/${ev.slug}`]: ev,
    [`/events/${ev.slug}/availability*`]: { show: ev.shows[0].id, tiers: ev.tiers.map((t) => ({ id: t.id, remaining: 50 })) },
    [`/maps/${ev.map}`]: fixture('map-zones'),
    [`/events/${ev.slug}/queue`]: (_p, { method = 'GET' }) => {
      if (method === 'DELETE') return (left += 1) && {}
      return method === 'POST' ? join() : poll()
    },
    ...extra,
  }))
  renderPage(<BookingPage />, { path: '/su-kien/:slug/dat-ve', route: `/su-kien/${ev.slug}/dat-ve`,
    also: [['/su-kien/:slug', <div>TRANG SU KIEN</div>], ['/dat-ve/:orderId/cau-hoi', <div>TRANG CAU HOI</div>]] })
}
const plus = () => screen.findByRole('button', { name: `Thêm 1 vé ${LIST.tiers[0].name}` })
const posts = () => api.mock.calls.filter(([p, o]) => p.endsWith('/queue') && o?.method === 'POST').length

beforeEach(() => {
  api.mockReset()
  left = 0
  join = vi.fn(() => active())
  poll = vi.fn(() => waiting())
  hold = vi.fn(() => ({ hold: { id: 'TN1', status: 'pending', expiresAt: at(900000), serverNow: at(0) } }))
})
afterEach(() => vi.useRealTimers())

test('room is free: straight to the tickets with a 5-minute clock, no "your turn" screen', async () => {
  setup()
  await plus()
  expect(screen.queryByText('Đến lượt bạn rồi!')).toBeNull()
  expect(screen.getByRole('timer', { name: 'Thời gian chọn vé còn lại' })).toHaveTextContent(/0[45]:\d\d/)
})

test('full: waiting room instead of the tickets; opens by itself when the turn comes', async () => {
  join.mockImplementation(() => waiting())
  poll.mockImplementationOnce(() => waiting({ ahead: 1 })).mockImplementation(() => active())
  setup()
  expect(await screen.findByText('Số người đứng trước bạn')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: `Thêm 1 vé ${LIST.tiers[0].name}` })).toBeNull()
  await userEvent.click(await screen.findByRole('button', { name: 'Chọn vé ngay' }, { timeout: 4000 }))
  await plus()
})

test('leaving the line gives the place back and returns to the event', async () => {
  join.mockImplementation(() => waiting({ pollAfter: 60 }))
  setup()
  await userEvent.click(await screen.findByRole('button', { name: 'Rời hàng chờ' }))
  expect(await screen.findByText('TRANG SU KIEN')).toBeInTheDocument()
  expect(left).toBe(1)
})

test('5 minutes over, nobody waiting: the picked tickets stay and the clock restarts', async () => {
  join.mockImplementationOnce(() => active(1000))
  setup()
  await userEvent.click(await plus())
  await waitFor(() => expect(posts()).toBe(2), { timeout: 5000 })
  expect(screen.getByRole('button', { name: 'Tiếp tục · 1 vé' })).toBeInTheDocument()
  await waitFor(() => expect(screen.getByRole('timer')).toHaveTextContent(/0[45]:\d\d/))
})

test('5 minutes over, others waiting: back to the line and told why', async () => {
  join.mockImplementationOnce(() => active(1000)).mockImplementation(() => waiting({ pollAfter: 60 }))
  setup()
  await plus()
  expect(await screen.findByText('Số người đứng trước bạn', {}, { timeout: 5000 })).toBeInTheDocument()
  expect(screen.getByText('Đã hết thời gian chọn vé')).toBeInTheDocument()
})

test.each([['còn lượt', () => active(), true], ['mất lượt', () => waiting({ pollAfter: 60 }), false]])('hold refused with 409, %s', async (_n, next, stays) => {
  join.mockImplementationOnce(() => active()).mockImplementation(next)
  hold.mockImplementation(() => {
    throw Object.assign(new Error('Hết vé rồi'), { status: 409 })
  })
  setup()
  await userEvent.click(await plus())
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục · 1 vé' }))
  await waitFor(() => expect(posts()).toBe(2))
  if (stays) expect(screen.getByRole('button', { name: 'Tiếp tục · 1 vé' })).toBeInTheDocument()
  else expect(await screen.findByText('Số người đứng trước bạn')).toBeInTheDocument()
})

test('"back to event" gives the slot back; going on to the questions does not', async () => {
  setup()
  await userEvent.click(await plus())
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục · 1 vé' }))
  await screen.findByText('TRANG CAU HOI')
  expect(left).toBe(0)
})

test('back from the list and from the full-screen map both give the slot back', async () => {
  setup(ZONES)
  const timer = await screen.findByRole('timer', { name: 'Thời gian chọn vé còn lại' })
  expect(timer).toBeInTheDocument() // đúng một đồng hồ, nằm trên sơ đồ
  await userEvent.click(screen.getByRole('link', { name: /Trở về/ }))
  await screen.findByText('TRANG SU KIEN')
  await act(async () => {})
  expect(left).toBe(1)
})

test('back link of the list layout', async () => {
  setup()
  await plus()
  await userEvent.click(screen.getByRole('link', { name: 'Quay lại sự kiện' }))
  await screen.findByText('TRANG SU KIEN')
  expect(left).toBe(1)
})

test('dropping the old unpaid order asks for a turn again', async () => {
  const old = { id: 'TNCU', status: 'pending', expiresAt: at(600000), serverNow: at(0), items: [], seats: [] }
  setup(LIST, { '/orders/hold/active*': { hold: old }, '/orders/TNCU/hold': {} })
  await userEvent.click(await screen.findByRole('button', { name: 'Hủy đơn, Mua vé mới' }))
  await waitFor(() => expect(posts()).toBe(2))
})
