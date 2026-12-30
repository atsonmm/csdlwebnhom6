// Chống phe vé (spec 2026-11-11-one-tier-per-order): chỉ một khu / hạng mỗi đơn; bộ đếm theo hạn mức tài khoản
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeBookingApi, renderPage } from '@/test/renderApp'
import BookingPage from './BookingPage'
import { resetMapCache } from '@/hooks/useMap'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const USER = { id: 1, name: 'Khách A', email: 'a@x.vn', phone: '0912345678', role: 'customer' }
const LIST = fixture('event-list-layout')
const ZONES = fixture('event-zones')
const NOTE = 'Lưu ý: Bạn chỉ có thể chọn vé trong 1 khu vực'
let posted = null
const HOLD = { id: 'TNHOLD0001', status: 'pending', expiresAt: '2099-01-01T00:15:00+07:00', serverNow: '2099-01-01T00:00:00+07:00' }

function setup(ev, availability, extra = {}) {
  posted = null
  api.mockImplementation(fakeBookingApi({
    '/auth/me': { user: USER },
    '/orders': { orders: [] },
    '/orders/hold': (path, opts) => {
      posted = opts.body
      return { hold: HOLD }
    },
    [`/events/${ev.slug}`]: ev,
    [`/events/${ev.slug}/availability*`]: availability,
    ...extra,
  }))
  renderPage(<BookingPage />, { path: '/su-kien/:slug/dat-ve', route: `/su-kien/${ev.slug}/dat-ve`, also: [['/dat-ve/:orderId/cau-hoi', <div>TRANG CAU HOI</div>]] })
}

const listEvent = (tiers = LIST.tiers.map((t) => ({ ...t, max: 4 }))) => ({ ...LIST, slug: 'mot-khu', tiers })
const avail = (ev, held = {}) => ({ show: ev.shows[0].id, tiers: ev.tiers.map((t) => ({ id: t.id, remaining: 50, ...(t.id in held ? { held: held[t.id] } : {}) })) })

beforeEach(() => {
  api.mockReset()
  resetMapCache?.()
})

test('choosing another tier replaces the selection', async () => {
  const ev = listEvent()
  const [a, b] = ev.tiers
  setup(ev, avail(ev))
  const plusA = await screen.findByRole('button', { name: `Thêm 1 vé ${a.name}` })
  await userEvent.click(plusA)
  await userEvent.click(plusA)
  expect(screen.getByRole('button', { name: 'Tiếp tục · 2 vé' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: `Thêm 1 vé ${b.name}` }))
  expect(await screen.findByText(`Bạn chỉ có thể chọn vé trong 1 khu vực — đã đổi sang ${b.name}`)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tiếp tục · 1 vé' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: `Bớt 1 vé ${a.name}` })).toBeDisabled() // A về 0
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục · 1 vé' }))
  expect(await screen.findByText('TRANG CAU HOI')).toBeInTheDocument()
  await waitFor(() => expect(posted).not.toBeNull())
  expect(posted.items).toEqual([{ tierId: b.id, qty: 1 }])
})

const MIXED = {
  ...ZONES, slug: 'gop-mot-khu', layout: 'mixed', map: 'btc7-9',
  tiers: [
    { id: 'ga', name: 'GA Trái', price: 300000, perks: '', capacity: 50, remaining: 50, max: 10, group: 'ga', groupLabel: 'GA', color: '#3b7dd8', seated: false },
    { id: 'vip', name: 'VIP', price: 900000, perks: '', capacity: 2, remaining: 2, max: 4, group: 'vip', groupLabel: 'VIP', color: '#f2b705', seated: true },
  ],
}
const MIXED_MAP = {
  id: 'btc7-9', kind: 'mixed', name: 'Sân khấu Một Khu', format: 'vector', viewBox: '0 0 1000 600', rowLabels: [],
  decor: [], groups: { ga: { label: 'GA', color: '#3b7dd8', ink: false }, vip: { label: 'VIP', color: '#f2b705', ink: true } },
  zones: [
    { id: 'ga', label: 'GA Trái', group: 'ga', cap: 50, kind: 'standing', text: ['GA Trái'], shape: { type: 'poly', points: '100,100 300,100 300,250 100,250', lx: 200, ly: 175 } },
    { id: 'khoi-a', label: 'Khối A', group: 'vip', cap: 2, kind: 'seated', text: ['Khối A'], shape: { type: 'poly', points: '440,290 520,290 520,310 440,310', lx: 480, ly: 300, seatR: 8 } },
  ],
  seats: [
    { id: 'khoi-a-A1', x: 460, y: 300, row: 'A', num: 1, section: 'khoi-a', group: 'vip', label: 'Khối A · Hàng A · Ghế 1' },
    { id: 'khoi-a-A2', x: 480, y: 300, row: 'A', num: 2, section: 'khoi-a', group: 'vip', label: 'Khối A · Hàng A · Ghế 2' },
  ],
}
const mixedAvail = { show: MIXED.shows[0].id, tiers: [{ id: 'ga', remaining: 50 }, { id: 'vip', remaining: 2 }], unavailableSeats: [] }

test('seat of another tier replaces the standing selection; picker shows the one-zone note', async () => {
  setup(MIXED, mixedAvail, { '/maps/btc7-9': MIXED_MAP })
  expect(await screen.findByText(NOTE)).toBeInTheDocument()
  await userEvent.click(await screen.findByRole('button', { name: /^GA Trái, 300\.000/ }))
  const dialog = await screen.findByRole('dialog', { name: 'Khu GA Trái' })
  expect(within(dialog).getByText(NOTE)).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Thêm 1 vé GA Trái' }))
  await userEvent.click(within(dialog).getByRole('button', { name: 'Chọn khu vực khác' }))
  await userEvent.click(screen.getByRole('button', { name: /^Khối A, 900\.000/ }))
  await userEvent.click(await screen.findByRole('button', { name: 'Khối A · Hàng A · Ghế 1' }))
  expect(await screen.findByText('Bạn chỉ có thể chọn vé trong 1 khu vực — đã đổi sang VIP')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Bỏ vé GA Trái' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục · 1 vé' }))
  expect(await screen.findByText('TRANG CAU HOI')).toBeInTheDocument()
  await waitFor(() => expect(posted).not.toBeNull())
  expect(posted.seats).toEqual(['khoi-a-A1'])
  expect(posted.items ?? []).toEqual([])
})

test('counter capped by tickets already held', async () => {
  const ev = listEvent()
  const a = ev.tiers[0]
  setup(ev, avail(ev, { [a.id]: 3 }))
  const plus = await screen.findByRole('button', { name: `Thêm 1 vé ${a.name}` })
  await waitFor(() => expect(screen.getByText(/ĐÃ CÓ 3 VÉ/)).toBeInTheDocument())
  await userEvent.click(plus)
  expect(plus).toBeDisabled() // 4 − 3 = 1
  expect(screen.getByRole('button', { name: 'Tiếp tục · 1 vé' })).toBeInTheDocument()
})

test('tier fully held: "Bạn đã mua đủ vé hạng này" and no plus', async () => {
  const ev = listEvent()
  const a = ev.tiers[0]
  setup(ev, avail(ev, { [a.id]: 4 }))
  expect(await screen.findByText('Bạn đã mua đủ vé hạng này')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: `Thêm 1 vé ${a.name}` })).toBeDisabled()
})

test('held resets with show', async () => {
  const s1 = LIST.shows[0]
  const s2 = { ...s1, id: 'suat-2', start: new Date(new Date(s1.start).getTime() + 86400000).toISOString(), closed: false }
  const ev = { ...listEvent(), shows: [s1, s2] }
  const a = ev.tiers[0]
  setup(ev, (path) => ({
    show: path.includes('suat-2') ? 'suat-2' : s1.id,
    tiers: ev.tiers.map((t) => ({ id: t.id, remaining: 50, held: t.id === a.id && !path.includes('suat-2') ? 4 : 0 })),
  }))
  expect(await screen.findByText('Bạn đã mua đủ vé hạng này')).toBeInTheDocument()
  const radios = await screen.findAllByRole('radio')
  await userEvent.click(radios[1])
  await waitFor(() => expect(screen.queryByText('Bạn đã mua đủ vé hạng này')).toBeNull())
  expect(screen.getByRole('button', { name: `Thêm 1 vé ${a.name}` })).toBeEnabled()
})
