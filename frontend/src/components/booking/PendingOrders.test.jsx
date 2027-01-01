import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import { PendingHoldsProvider } from '@/context/PendingHoldsProvider'
import PendingDot from '@/components/layout/PendingDot'
import PendingOrders from './PendingOrders'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const at = (ms) => new Date(Date.now() + ms).toISOString()
const holdOf = (over = {}) => ({
  id: 'TNCHO00001', status: 'pending', slug: 'dem-nhac', title: 'Đêm Nhạc Chờ Trả', start: '2099-12-30T19:30:00+07:00', startTime: '19:30', endTime: '22:00',
  expiresAt: at(600_000), serverNow: at(0), items: [{ tierId: 'v', name: 'VIP', price: 500000, qty: 2 }], seats: [], total: 1000000,
  buyer: { name: 'A', email: 'a@x.vn', phone: '0912345678' }, ...over,
})
const open = (props) => renderPage(<PendingHoldsProvider><PendingDot /><PendingOrders {...props} /></PendingHoldsProvider>)
const dot = () => screen.queryByText('Có đơn chờ thanh toán')
let holds
let remove

beforeEach(() => {
  holds = [holdOf()]
  remove = vi.fn(() => {
    holds = []
    return null
  })
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: { id: 1, name: 'A', email: 'a@x.vn', role: 'customer' } },
    '/orders': { orders: [] },
    '/orders/holds': () => ({ holds: structuredClone(holds) }),
    '/orders/TNCHO00001/hold': (_path, opts) => opts.method === 'DELETE' && remove(),
  }))
})

test('shows the order with a countdown and a button back to payment', async () => {
  open()
  expect(await screen.findByText('Đêm Nhạc Chờ Trả')).toBeInTheDocument()
  expect(dot()).toBeInTheDocument() // chấm đỏ ở menu dùng chung dữ liệu
  expect(screen.getByText('2 × VIP')).toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveTextContent(/^(10:00|09:5\d)$/)
  expect(screen.getByRole('link', { name: 'Thanh toán tiếp' })).toHaveAttribute('href', '/dat-ve/TNCHO00001/thanh-toan')
})

test('buyer not filled in yet → back to the information step', async () => {
  holds = [holdOf({ buyer: null, seats: [{ id: 's1', label: 'A1' }] })]
  open()
  expect(await screen.findByRole('link', { name: 'Thanh toán tiếp' })).toHaveAttribute('href', '/dat-ve/TNCHO00001/cau-hoi')
  expect(screen.getByText(/A1/)).toBeInTheDocument()
})

test('no pending order → nothing on the page', async () => {
  holds = []
  open()
  await waitFor(() => expect(api).toHaveBeenCalledWith('/orders/holds'))
  expect(screen.queryByText('Chờ thanh toán')).toBeNull()
  expect(dot()).toBeNull()
})

test('cancel asks first; keeping the order does not release it', async () => {
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Huỷ đơn' }))
  await userEvent.click(screen.getByRole('button', { name: 'Giữ lại đơn' }))
  expect(remove).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Huỷ đơn' }))
  await userEvent.click(screen.getByRole('button', { name: 'Hủy đơn' }))
  await waitFor(() => expect(screen.queryByText('Đêm Nhạc Chờ Trả')).toBeNull())
  expect(remove).toHaveBeenCalledOnce()
  expect(dot()).toBeNull() // huỷ xong thì chấm đỏ tắt ngay
})

test('cancel fails on the network → order stays and the user is told', async () => {
  remove.mockImplementation(() => {
    throw new Error('mất mạng')
  })
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Huỷ đơn' }))
  await userEvent.click(screen.getByRole('button', { name: 'Hủy đơn' }))
  expect(await screen.findByText('Chưa huỷ được đơn, vui lòng thử lại')).toBeInTheDocument()
  expect(screen.getByText('Đêm Nhạc Chờ Trả')).toBeInTheDocument()
})

test('time runs out → the order disappears and tickets are reloaded', async () => {
  holds = [holdOf({ expiresAt: at(1200) })]
  const onExpire = vi.fn()
  open({ onExpire })
  await screen.findByText('Đêm Nhạc Chờ Trả')
  holds = []
  await waitFor(() => expect(onExpire).toHaveBeenCalled(), { timeout: 4000 })
  await waitFor(() => expect(screen.queryByText('Chờ thanh toán')).toBeNull())
})

test('coming back to the tab refreshes the list', async () => {
  holds = []
  open()
  await waitFor(() => expect(api).toHaveBeenCalledWith('/orders/holds'))
  holds = [holdOf()]
  act(() => {
    window.dispatchEvent(new Event('focus'))
  })
  expect(await screen.findByText('Đêm Nhạc Chờ Trả')).toBeInTheDocument()
})

test('signed out → no request, no dot', async () => {
  const calls = fakeApi({ '/orders/holds': { holds } })
  api.mockImplementation(calls)
  open()
  await waitFor(() => expect(api).toHaveBeenCalledWith('/auth/me'))
  expect(api).not.toHaveBeenCalledWith('/orders/holds')
  expect(dot()).toBeNull()
})

test('the dot goes out by itself when the hold expires, on any page', async () => {
  holds = [holdOf({ expiresAt: at(300) })]
  renderPage(<PendingHoldsProvider><PendingDot /></PendingHoldsProvider>)
  await screen.findByText('Có đơn chờ thanh toán')
  holds = []
  await waitFor(() => expect(dot()).toBeNull(), { timeout: 4000 })
})
