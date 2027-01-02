import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import CategoryBar from '@/components/layout/header/CategoryBar'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import EventResalePage from './EventResalePage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const USER = { id: 1, name: 'Khách A', email: 'a@x.vn', phone: '0912345678', role: 'customer' }
const base = {
  slug: 'dem-nhac', title: 'Đêm Nhạc', allowPartial: true, soldQty: 0, seats: [], showId: '20261230-1930',
  start: '2026-12-30T19:30:00+07:00', startTime: '19:30', status: 'listed', earned: 0, createdAt: '2026-11-11T10:00:00+07:00', mine: false,
}
const STANDING = { ...base, id: 'RSL000000001', tier: { id: 'ga', name: 'GA Trái (Standing)', color: '#3b7dd8' }, qty: 2,
  price: 2200000, originalPrice: 2500000, discountPct: 12 }
const SEATED = { ...base, id: 'RSL000000002', tier: { id: 'vip', name: 'VIP', color: null }, qty: 2,
  seats: [{ id: 's1', row: 'A', num: 1 }, { id: 's2', row: 'A', num: 2 }], price: 900000, originalPrice: 900000, discountPct: 0 }
const WHOLE = { ...base, id: 'RSL000000003', tier: { id: 'ga', name: 'GA Phải', color: '#3b7dd8' }, qty: 2, allowPartial: false,
  price: 2000000, originalPrice: 2500000, discountPct: 20 }
const HOLD_BODY = { id: 'TNHOLD0001', kind: 'resale', status: 'pending', slug: 'dem-nhac' }
const PAGE = {
  event: { slug: 'dem-nhac', title: 'Đêm Nhạc', posterUrl: null, venue: 'Nhà hát Lớn', address: '1 Tràng Tiền', city: 'Hà Nội',
    start: '2026-12-30T19:30:00+07:00', startTime: '19:30', endTime: '22:00' },
  shows: [{ id: '20261230-1930', start: '2026-12-30T19:30:00+07:00', startTime: '19:30' }],
  tiers: [{ id: 'ga', name: 'GA', color: '#3b7dd8' }, { id: 'vip', name: 'VIP', color: null }],
  listings: [STANDING, SEATED, WHOLE],
}
let holdResult
let page

beforeEach(() => {
  window.sessionStorage.clear()
  holdResult = () => ({ hold: { ...HOLD_BODY } })
  page = PAGE
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: USER },
    '/orders': { orders: [] },
    '/events/dem-nhac/resale*': () => structuredClone(page),
    '/resale/listings/*': (path, opts) => holdResult(path, opts),
  }))
})

const open = () => renderPage(<EventResalePage />, {
  path: '/su-kien/:slug/ban-lai',
  route: '/su-kien/dem-nhac/ban-lai',
  also: [['/dat-ve/:orderId/cau-hoi', <div>TRANG CAU HOI</div>]],
})
const getCalls = () => api.mock.calls.filter(([p]) => p.startsWith('/events/dem-nhac/resale')).map(([p]) => p)

test('cards show original price struck through, discount and short seat codes', async () => {
  open()
  const card = await screen.findByRole('article', { name: 'Tin RSL000000001' })
  expect(card).toHaveTextContent('−12%')
  expect(card).toHaveTextContent('2.500.000 ₫')
  expect(within(card).getByText('Mua lẻ')).toBeInTheDocument()
  const seated = screen.getByRole('article', { name: 'Tin RSL000000002' })
  expect(seated).toHaveTextContent('A-1, A-2')
  expect(seated).toHaveTextContent('bằng giá gốc')
  expect(screen.getByRole('article', { name: 'Tin RSL000000003' })).toHaveTextContent('Mua cả tin')
})

test('filters and sort go to the API query', async () => {
  open()
  await screen.findByRole('article', { name: 'Tin RSL000000001' })
  await userEvent.selectOptions(screen.getByLabelText('Sắp xếp'), 'price_desc')
  await waitFor(() => expect(getCalls()).toContain('/events/dem-nhac/resale?sort=price_desc'))
  expect(screen.queryByLabelText('Khu')).toBeNull() // đã bỏ bộ lọc chọn khu
  await userEvent.click(screen.getByRole('checkbox', { name: 'Chỉ tin cho mua lẻ' }))
  await waitFor(() => expect(getCalls()).toContain('/events/dem-nhac/resale?sort=price_desc&partial=true'))
})

test('sort A → Z orders listings by tier name on the page', async () => {
  open()
  await screen.findByRole('article', { name: 'Tin RSL000000001' })
  await userEvent.selectOptions(screen.getByLabelText('Sắp xếp'), 'name_asc')
  await waitFor(() => {
    const names = screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))
    expect(names).toEqual(['Tin RSL000000003', 'Tin RSL000000001', 'Tin RSL000000002']) // GA Phải, GA Trái, VIP
  })
})

test('partial buy of a standing listing holds the tickets and enters the normal checkout', async () => {
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Mua tin RSL000000001' }))
  const dialog = screen.getByRole('dialog', { name: 'Mua tin RSL000000001' })
  expect(within(dialog).getByText('4.400.000 ₫')).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Bớt 1 vé GA Trái (Standing)' }))
  await userEvent.click(within(dialog).getByRole('button', { name: /^Tiếp tục/ }))
  await waitFor(() => expect(api).toHaveBeenCalledWith('/resale/listings/RSL000000001/hold', { method: 'POST', body: { qty: 1, price: 2200000 } }))
  expect(await screen.findByText('TRANG CAU HOI')).toBeInTheDocument() // /dat-ve/:orderId/cau-hoi như đặt vé thường
  expect(window.sessionStorage.getItem('tn:pick:TNHOLD0001')).toBe('/su-kien/dem-nhac/ban-lai') // hết giờ → về danh sách bán lại
})

test('seated listing: pick seats by seat id (never by ticket code)', async () => {
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Mua tin RSL000000002' }))
  const dialog = screen.getByRole('dialog', { name: 'Mua tin RSL000000002' })
  await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Ghế A-1' }))
  await userEvent.click(within(dialog).getByRole('button', { name: /^Tiếp tục/ }))
  await waitFor(() => expect(api).toHaveBeenCalledWith('/resale/listings/RSL000000002/hold', { method: 'POST', body: { seatIds: ['s1'], price: 900000 } }))
})

test('whole-listing buy has no quantity choice; a failed hold (409) shows the message and reloads the list', async () => {
  holdResult = () => {
    const err = new Error('Vé vừa được người khác mua hoặc tin đã đóng')
    err.status = 409
    throw err
  }
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Mua tin RSL000000003' }))
  const dialog = screen.getByRole('dialog', { name: 'Mua tin RSL000000003' })
  expect(within(dialog).queryByRole('button', { name: /^Bớt 1 vé/ })).toBeNull()
  const before = getCalls().length
  await userEvent.click(within(dialog).getByRole('button', { name: /^Tiếp tục/ }))
  expect(await screen.findByText('Vé vừa được người khác mua hoặc tin đã đóng')).toBeInTheDocument()
  await waitFor(() => expect(getCalls().length).toBeGreaterThan(before))
  expect(screen.queryByText('TRANG CAU HOI')).toBeNull()
  expect(await screen.findByRole('article', { name: 'Tin RSL000000001' })).toBeInTheDocument() // ở lại danh sách
})

test('dialog respects the account cap (maxBuy): stepper limit, notice, and a whole-listing that does not fit is blocked', async () => {
  page = { ...PAGE, listings: [{ ...STANDING, maxBuy: 1 }, { ...WHOLE, maxBuy: 1 }] }
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Mua tin RSL000000001' }))
  let dialog = screen.getByRole('dialog', { name: 'Mua tin RSL000000001' })
  expect(within(dialog).getByText('Bạn còn mua được 1 vé hạng này.')).toBeInTheDocument()
  expect(within(dialog).getByRole('button', { name: /^Thêm 1 vé/ })).toBeDisabled()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }))
  await userEvent.click(screen.getByRole('button', { name: 'Mua tin RSL000000003' }))
  dialog = screen.getByRole('dialog', { name: 'Mua tin RSL000000003' })
  expect(within(dialog).getByText(/vượt hạn mức của bạn/)).toBeInTheDocument()
  expect(within(dialog).getByRole('button', { name: /^Tiếp tục/ })).toBeDisabled()
})

test('category bar shows "Vé bán lại" only on a specific event', () => {
  const { unmount } = render(
    <MemoryRouter initialEntries={['/su-kien/dem-nhac']}>
      <CategoryBar active={null} onChange={() => {}} />
    </MemoryRouter>,
  )
  expect(screen.getByRole('link', { name: 'Vé bán lại' })).toHaveAttribute('href', '/su-kien/dem-nhac/ban-lai')
  unmount()
  render(
    <MemoryRouter initialEntries={['/']}>
      <CategoryBar active={null} onChange={() => {}} />
    </MemoryRouter>,
  )
  expect(screen.queryByRole('link', { name: 'Vé bán lại' })).toBeNull()
})

test('with no listings and no filter the page does not blame the filter', async () => {
  page = { ...PAGE, listings: [] }
  open()
  expect(await screen.findByText('Hiện chưa ai bán lại vé của sự kiện này.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('checkbox', { name: 'Chỉ tin cho mua lẻ' }))
  expect(await screen.findByText('Chưa có vé bán lại phù hợp.')).toBeInTheDocument()
})

test('breadcrumb leads to home, all resale tickets and the event', async () => {
  open()
  const nav = await screen.findByRole('navigation', { name: 'Breadcrumb' })
  expect(within(nav).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
    ['Trang chủ', '/'], ['Vé đang bán lại', '/ve-ban-lai'], ['Đêm Nhạc', '/su-kien/dem-nhac'],
  ])
  expect(within(nav).getByText('Vé bán lại')).toHaveAttribute('aria-current', 'page')
})
