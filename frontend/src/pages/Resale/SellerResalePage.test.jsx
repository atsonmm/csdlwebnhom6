import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { mainNav } from '@/constants/navigation'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import SellerResalePage from './SellerResalePage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const USER = { id: 1, name: 'Khách A', email: 'a@x.vn', phone: '0912345678', role: 'customer' }
const LISTING = {
  id: 'RSL123456789', slug: 'dem-nhac', title: 'Đêm Nhạc', tier: { id: 'vip', name: 'VIP', color: '#f2b705' },
  allowPartial: true, qty: 2, soldQty: 0, seats: [], showId: '20261230-1930', start: '2026-12-30T19:30:00+07:00',
  startTime: '19:30', price: 800000, originalPrice: 900000, discountPct: 11, status: 'listed', earned: 0,
  createdAt: '2026-11-11T10:00:00+07:00', mine: true,
}
const MINE = {
  eligible: [{
    slug: 'dem-nhac', title: 'Đêm Nhạc', posterUrl: null, showId: '20261230-1930', start: '2026-12-30T19:30:00+07:00',
    startTime: '19:30', venue: 'Nhà hát Lớn', tierId: 'thuong', tierName: 'Vé thường', color: null,
    tickets: [
      { code: 'AAAA-1111', price: 500000, orderId: 'TN1', seat: null },
      { code: 'BBBB-2222', price: 500000, orderId: 'TN1', seat: null },
    ],
  }],
  listings: [LISTING, { ...LISTING, id: 'RSL000000002', status: 'sold', qty: 0, soldQty: 2, earned: 1600000 }],
  earnedTotal: 1600000,
  feePct: 5,
  cutoffHours: 2,
}
let postResult

beforeEach(() => {
  postResult = () => ({ listing: LISTING })
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: USER },
    '/orders': { orders: [] },
    '/resale/mine': MINE,
    '/resale/listings*': (path, opts) => postResult(path, opts),
  }))
})

test('header: "Bán lại vé" sits to the left of "Tạo sự kiện"', () => {
  const labels = mainNav.map((i) => i.label)
  expect(labels.indexOf('Bán lại vé')).toBeGreaterThanOrEqual(0)
  expect(labels.indexOf('Bán lại vé')).toBeLessThan(labels.indexOf('Tạo sự kiện'))
  expect(mainNav.find((i) => i.label === 'Bán lại vé').href).toBe('/ban-lai-ve')
})

test('shows eligible tickets, active and closed listings, earned total', async () => {
  renderPage(<SellerResalePage />)
  const form = await screen.findByRole('form', { name: 'Đăng bán Vé thường · Đêm Nhạc' })
  expect(within(form).getAllByRole('checkbox', { name: /^Chọn vé/ })).toHaveLength(2)
  expect(screen.getByText('RSL123456789')).toBeInTheDocument()
  expect(screen.getByText('Tổng bán lại (kể cả phần đang giữ)').parentElement).toHaveTextContent('1.600.000 ₫')
})

test('price above face price is blocked before sending', async () => {
  renderPage(<SellerResalePage />)
  const form = await screen.findByRole('form', { name: 'Đăng bán Vé thường · Đêm Nhạc' })
  await userEvent.click(within(form).getByRole('checkbox', { name: 'Chọn vé 1' }))
  const price = within(form).getByLabelText('Giá bán mỗi vé')
  await userEvent.clear(price)
  await userEvent.type(price, '600000')
  expect(within(form).getByText('Giá bán lại không được cao hơn giá gốc 500.000 ₫')).toBeInTheDocument()
  expect(within(form).getByRole('button', { name: /Đăng bán/ })).toBeDisabled()
})

test('posting a listing sends ticket codes, price and partial flag', async () => {
  renderPage(<SellerResalePage />)
  const form = await screen.findByRole('form', { name: 'Đăng bán Vé thường · Đêm Nhạc' })
  await userEvent.click(within(form).getByRole('checkbox', { name: 'Chọn vé 1' }))
  await userEvent.click(within(form).getByRole('checkbox', { name: 'Chọn vé 2' }))
  const price = within(form).getByLabelText('Giá bán mỗi vé')
  await userEvent.clear(price)
  await userEvent.type(price, '450000')
  await userEvent.click(within(form).getByRole('checkbox', { name: 'Cho mua lẻ' }))
  await userEvent.click(within(form).getByRole('button', { name: 'Đăng bán 2 vé' }))
  const dialog = screen.getByRole('dialog', { name: 'Xác nhận đăng bán' })
  await userEvent.click(within(dialog).getByRole('checkbox', { name: /mã QR của các vé này sẽ bị ẩn/ }))
  await userEvent.click(within(dialog).getByRole('checkbox', { name: /mã QR cũ của tôi bị huỷ/ }))
  await userEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận đăng bán' }))
  await waitFor(() => expect(api).toHaveBeenCalledWith('/resale/listings', {
    method: 'POST', body: { ticketCodes: ['AAAA-1111', 'BBBB-2222'], price: 450000, allowPartial: false },
  }))
})

test('cancelling a listing calls DELETE; server errors show as toast', async () => {
  renderPage(<SellerResalePage />)
  await screen.findByText('RSL123456789')
  postResult = (path, opts) => {
    if (opts.method === 'DELETE') {
      const err = new Error('Tin đã đóng, không gỡ được nữa')
      err.status = 409
      throw err
    }
    return { listing: LISTING }
  }
  await userEvent.click(screen.getByRole('button', { name: 'Gỡ tin RSL123456789' }))
  expect(api).not.toHaveBeenCalledWith('/resale/listings/RSL123456789', expect.anything()) // mới mở hộp xác nhận
  const dialog = screen.getByRole('dialog', { name: 'Xác nhận gỡ tin' })
  const confirm = within(dialog).getByRole('button', { name: 'Xác nhận gỡ tin' })
  expect(confirm).toBeDisabled()
  await userEvent.click(within(dialog).getByRole('checkbox'))
  await userEvent.click(confirm)
  await waitFor(() => expect(api).toHaveBeenCalledWith('/resale/listings/RSL123456789', { method: 'DELETE', body: {} }))
  expect(await screen.findByText('Tin đã đóng, không gỡ được nữa')).toBeInTheDocument()
})

test('shows the net amount after the platform fee and the listing cutoff', async () => {
  renderPage(<SellerResalePage />)
  const form = await screen.findByRole('form', { name: 'Đăng bán Vé thường · Đêm Nhạc' })
  const price = within(form).getByLabelText('Giá bán mỗi vé')
  await userEvent.clear(price)
  await userEvent.type(price, '400000')
  expect(within(form).getByText('380.000 ₫')).toBeInTheDocument() // 400.000 − 5 %
  expect(within(form).getByText(/mỗi vé sau phí 5%/)).toBeInTheDocument()
  expect(within(form).getByText(/trước giờ diễn ít nhất 2 giờ/)).toBeInTheDocument()
})

const listingCalls = () => api.mock.calls.filter(([p, o]) => p === '/resale/listings' && o?.method === 'POST')

async function openConfirm(priceText) {
  renderPage(<SellerResalePage />)
  const form = await screen.findByRole('form', { name: 'Đăng bán Vé thường · Đêm Nhạc' })
  await userEvent.click(within(form).getByRole('checkbox', { name: 'Chọn vé 1' }))
  const price = within(form).getByLabelText('Giá bán mỗi vé')
  await userEvent.clear(price)
  await userEvent.type(price, priceText)
  await userEvent.click(within(form).getByRole('button', { name: 'Đăng bán 1 vé' }))
  return { form, dialog: screen.getByRole('dialog', { name: 'Xác nhận đăng bán' }) }
}

test('clicking "Đăng bán" only opens a confirmation: summary with fee and net, nothing is sent yet', async () => {
  const { dialog } = await openConfirm('400000')
  expect(within(dialog).getByText('Đêm Nhạc')).toBeInTheDocument()
  expect(within(dialog).getByText('−20.000 ₫')).toBeInTheDocument() // phí 5%
  expect(within(dialog).getAllByText('380.000 ₫').length).toBeGreaterThan(0) // bạn nhận được
  expect(within(dialog).queryByRole('alert')).toBeNull() // 400.000 ≥ 50% của 500.000
  expect(listingCalls()).toHaveLength(0)
})

test('confirmation needs both "Tôi hiểu" ticks; "Quay lại sửa" and Esc close it and keep the form', async () => {
  const { form, dialog } = await openConfirm('400000')
  const ok = within(dialog).getByRole('button', { name: 'Xác nhận đăng bán' })
  expect(ok).toBeDisabled()
  await userEvent.click(within(dialog).getByRole('checkbox', { name: /mã QR của các vé này sẽ bị ẩn/ }))
  expect(ok).toBeDisabled() // mới tích một ô
  await userEvent.click(within(dialog).getByRole('checkbox', { name: /mã QR cũ của tôi bị huỷ/ }))
  expect(ok).toBeEnabled()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Quay lại sửa' }))
  expect(screen.queryByRole('dialog', { name: 'Xác nhận đăng bán' })).toBeNull()
  expect(within(form).getByLabelText('Giá bán mỗi vé')).toHaveValue('400000') // form giữ nguyên
  await userEvent.click(within(form).getByRole('button', { name: 'Đăng bán 1 vé' }))
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Xác nhận đăng bán' })).toBeNull()
  expect(listingCalls()).toHaveLength(0)
})

test('a price below half of face value shows a warning in the confirmation', async () => {
  const { dialog } = await openConfirm('200000')
  expect(within(dialog).getByRole('alert')).toHaveTextContent('Giá thấp hơn một nửa giá gốc')
})

test('"Giữ tin" closes the cancel dialog without calling the API', async () => {
  renderPage(<SellerResalePage />)
  await screen.findByText('RSL123456789')
  await userEvent.click(screen.getByRole('button', { name: 'Gỡ tin RSL123456789' }))
  await userEvent.click(screen.getByRole('button', { name: 'Giữ tin' }))
  expect(screen.queryByRole('dialog', { name: 'Xác nhận gỡ tin' })).not.toBeInTheDocument()
  expect(api).not.toHaveBeenCalledWith('/resale/listings/RSL123456789', expect.anything())
})

test('cancel dialog warns when buyers are holding tickets of the listing', async () => {
  api.mockImplementation(fakeApi({
    '/auth/me': { user: USER },
    '/orders': { orders: [] },
    '/resale/mine': { ...MINE, listings: [{ ...LISTING, heldQty: 2 }] },
  }))
  renderPage(<SellerResalePage />)
  await screen.findByText('RSL123456789')
  await userEvent.click(screen.getByRole('button', { name: 'Gỡ tin RSL123456789' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Đang có 2 vé được người mua giữ chỗ')
})

const openFrom = (ticket) => renderPage(<SellerResalePage />, { path: '/ban-lai-ve', route: { pathname: '/ban-lai-ve', state: { ticket } } })

test('coming from a ticket: that ticket is already picked, nothing is posted yet', async () => {
  openFrom('BBBB-2222')
  const form = await screen.findByRole('form', { name: 'Đăng bán Vé thường · Đêm Nhạc' })
  expect(within(form).getByRole('checkbox', { name: 'Chọn vé 1' })).not.toBeChecked()
  expect(within(form).getByRole('checkbox', { name: 'Chọn vé 2' })).toBeChecked()
  expect(within(form).getByRole('button', { name: 'Đăng bán 1 vé' })).toBeEnabled()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(api.mock.calls.some(([p]) => p === '/resale/listings')).toBe(false)
})

test('coming from a ticket that can no longer be sold says so', async () => {
  openFrom('ZZZZ-9999')
  expect(await screen.findByRole('alert')).toHaveTextContent('hiện không bán lại được')
})

test('change the price of a live listing: checks it, shows what the seller gets, keeps the dialog on a server error', async () => {
  renderPage(<SellerResalePage />)
  await userEvent.click(await screen.findByRole('button', { name: 'Sửa giá tin RSL123456789' }))
  const dialog = screen.getByRole('dialog', { name: 'Sửa giá' })
  const input = within(dialog).getByLabelText('Giá mới mỗi vé')
  const save = within(dialog).getByRole('button', { name: 'Lưu giá mới' })
  expect(save).toBeDisabled() // chưa đổi gì
  await userEvent.clear(input)
  await userEvent.type(input, '950000')
  expect(dialog).toHaveTextContent('không được cao hơn giá gốc')
  expect(save).toBeDisabled()
  await userEvent.clear(input)
  await userEvent.type(input, '700000')
  expect(dialog).toHaveTextContent(/Bạn nhận được mỗi vé: 700\.000/)

  postResult = () => { throw new Error('Đang có người giữ chỗ') }
  await userEvent.click(save)
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Đang có người giữ chỗ')
  postResult = () => ({ listing: { ...LISTING, price: 700000 } })
  await userEvent.click(save)
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(api).toHaveBeenCalledWith('/resale/listings/RSL123456789', { method: 'PATCH', body: { price: 700000 } })
  expect(await screen.findByText('Đã đổi giá tin')).toBeInTheDocument()
})

test('sits in the account frame: the left menu stays and marks "Bán lại vé"', async () => {
  renderPage(<SellerResalePage />, { path: '/ban-lai-ve', route: '/ban-lai-ve' })
  const menu = await screen.findByRole('navigation', { name: 'Menu tài khoản' })
  expect(within(menu).getByRole('link', { name: 'Bán lại vé' })).toHaveAttribute('aria-current', 'page')
  expect(within(menu).getByRole('link', { name: 'Đơn hàng của tôi' })).not.toHaveAttribute('aria-current')
  expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Bán lại vé'])
})
