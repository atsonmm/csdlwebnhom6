import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { customerOrder } from '@/test/customerOrder'
import { fakeApi, renderPage } from '@/test/renderApp'
import MyTicketsPage from './MyTicketsPage'
import OrderDetailPage from './OrderDetailPage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const USER = { id: 1, name: 'Khách A', email: 'a@x.vn', phone: '0912345678', role: 'customer' }
let orders

beforeEach(() => {
  orders = [customerOrder()]
  api.mockReset()
  api.mockImplementation(fakeApi({ '/auth/me': { user: USER }, '/orders': () => ({ orders: structuredClone(orders) }) }))
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const open = (id = 'TNP9A4A8DA') => renderPage(<OrderDetailPage />, { path: '/ve-cua-toi/:orderId', route: `/ve-cua-toi/${id}` })

test('shows buyer, lines with seats, discount and total', async () => {
  const k = customerOrder().tickets[0]
  orders = [customerOrder({
    items: [{ tierId: 've-2', name: 'VIP', price: 900000, qty: 2 }],
    tickets: [{ ...k, seat: 'A1' }, { ...k, code: 'AAAA-BBBB', seat: 'A2' }],
    subtotal: 1800000, discount: 100000, coupon: 'GIAM100', total: 1700000,
  })]
  open()
  expect(await screen.findByText('Lê Thu Hà')).toBeInTheDocument()
  expect(screen.getByText('ha@x.vn')).toBeInTheDocument()
  expect(screen.getByText('0900000003')).toBeInTheDocument()
  expect(screen.getByText('QR ngân hàng')).toBeInTheDocument()
  expect(screen.getByText('Ghế: A1, A2')).toBeInTheDocument()
  expect(screen.getByText('Giảm giá (GIAM100)')).toBeInTheDocument()
  expect(screen.getByText(/1[.]700[.]000/)).toBeInTheDocument()
  expect(screen.queryByText(/K7QF/)).toBeNull() // hoá đơn không in mã vé
})

test('refunded order shows the amount given back and the reason', async () => {
  orders = [customerOrder({ status: 'refunded', refundAmount: 450000, refundedAt: '2026-11-08T10:00:00+07:00', cancelReason: 'Mưa bão' })]
  open()
  expect(await screen.findByText('Mưa bão')).toBeInTheDocument()
  expect(screen.getByText(/450[.]000/)).toBeInTheDocument()
})

test('print button prints only the invoice block', async () => {
  const print = vi.fn()
  vi.stubGlobal('print', print)
  const { container } = open()
  await userEvent.click(await screen.findByRole('button', { name: 'In hoá đơn' }))
  expect(print).toHaveBeenCalledOnce()
  expect(container.querySelectorAll('[data-print-area]')).toHaveLength(1)
})

test('an order of another account → not found', async () => {
  open('TNKHACNGUOI')
  expect(await screen.findByText('Không tìm thấy đơn hàng')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'In hoá đơn' })).toBeNull()
})

test('network error says so (not "not found") and can retry', async () => {
  let down = true
  api.mockImplementation(fakeApi({ '/auth/me': { user: USER }, '/orders': () => {
    if (down) throw new Error('mất mạng')
    return { orders: structuredClone(orders) }
  } }))
  open()
  expect(await screen.findByText('Không tải được đơn hàng')).toBeInTheDocument()
  expect(screen.queryByText('Không tìm thấy đơn hàng')).toBeNull()
  down = false
  await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByText('Lê Thu Hà')).toBeInTheDocument()
})

test('My tickets links each order to its detail page, refunded ones too', async () => {
  const k = customerOrder().tickets[0]
  orders = [customerOrder({ tickets: [k, { ...k, code: 'AAAA-BBBB' }] }), customerOrder({ id: 'TNHOANTIEN', status: 'refunded' })]
  renderPage(<MyTicketsPage />)
  await waitFor(() => expect(screen.getAllByRole('link', { name: /Chi tiết đơn/ })).toHaveLength(2)) // mỗi đơn một nút, không phải mỗi vé
  expect(screen.getAllByRole('link', { name: /Chi tiết đơn/ }).map((a) => a.getAttribute('href'))).toEqual(['/ve-cua-toi/TNP9A4A8DA', '/ve-cua-toi/TNHOANTIEN'])
})
