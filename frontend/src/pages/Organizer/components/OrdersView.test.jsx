import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'
import OrdersView from './OrdersView'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const ORDERS = fixture('org-orders')
const EVENTS = fixture('org-me').events
let response

beforeEach(() => {
  response = ORDERS
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/organizer/orders*': () => structuredClone(response),
  }))
})

const calls = () => api.mock.calls.map(([p]) => p).filter((p) => p.startsWith('/organizer/orders'))
const lastQuery = () => new URLSearchParams(calls().at(-1).split('?')[1] || '')
const row = (id) => screen.getByText(id).closest('li')

test('one row per order with buyer, total and status stamp', async () => {
  renderPage(<OrdersView events={EVENTS} />)
  await screen.findByText('TNP9A4A8DA')
  expect(within(row('TNP9A4A8DA')).getByText('Lê Thu Hà')).toBeInTheDocument()
  expect(within(row('TNP9A4A8DA')).getByText('850.000 ₫')).toBeInTheDocument()
  expect(within(row('TNP9A4A8DA')).getByText('Đã trả')).toBeInTheDocument()
  expect(within(row('TNK7QF29XM')).getByText('Đã hoàn')).toBeInTheDocument()
  expect(within(row('TNZ3HD72PL')).getByText('Đã huỷ')).toBeInTheDocument()
  expect(screen.getByText('Doanh thu đã thu').closest('div')).toHaveTextContent('850.000 ₫')
})

test('search is debounced and sends q with page=1', async () => {
  renderPage(<OrdersView events={EVENTS} />)
  await screen.findByText('TNP9A4A8DA')
  const before = calls().length
  await userEvent.type(screen.getByRole('searchbox', { name: 'Tìm mã đơn, tên, email, SĐT' }), 'thu hà')
  expect(calls().length).toBe(before) // chưa gọi trong lúc đang gõ
  await waitFor(() => expect(lastQuery().get('q')).toBe('thu hà'))
  expect(calls().length).toBe(before + 1)
  expect(lastQuery().get('page')).toBe('1')
})

test('event, status and date filters go to the API and reset to page 1', async () => {
  response = { ...ORDERS, total: 45 }
  renderPage(<OrdersView events={EVENTS} />)
  await screen.findByText('TNP9A4A8DA')
  await userEvent.click(screen.getByRole('button', { name: 'Trang sau' }))
  await waitFor(() => expect(lastQuery().get('page')).toBe('2'))
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sự kiện' }), String(EVENTS[0].id))
  await waitFor(() => expect(lastQuery().get('eventId')).toBe(String(EVENTS[0].id)))
  expect(lastQuery().get('page')).toBe('1')
  await userEvent.click(screen.getByRole('tab', { name: 'Đã hoàn' }))
  await waitFor(() => expect(lastQuery().get('status')).toBe('refunded'))
  await userEvent.type(screen.getByLabelText('Từ ngày'), '2026-11-01')
  await waitFor(() => expect(lastQuery().get('from')).toBe('2026-11-01'))
  await userEvent.type(screen.getByLabelText('Đến ngày'), '2026-11-07')
  await waitFor(() => expect(lastQuery().get('to')).toBe('2026-11-07'))
  expect(lastQuery().has('q')).toBe(false) // khoá rỗng không gửi
})

test('"Trang sau" is disabled on the last page', async () => {
  response = { ...ORDERS, total: 40, page: 2 }
  renderPage(<OrdersView events={EVENTS} />)
  await screen.findByText('TNP9A4A8DA')
  expect(screen.getByRole('button', { name: 'Trang sau' })).toBeEnabled() // trang 1 / 2
  await userEvent.click(screen.getByRole('button', { name: 'Trang sau' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Trang sau' })).toBeDisabled())
  expect(screen.getByRole('button', { name: 'Trang trước' })).toBeEnabled()
})

test('empty result → message', async () => {
  response = { ...ORDERS, orders: [], total: 0, summary: { paidOrders: 0, paidRevenue: 0, tickets: 0 } }
  renderPage(<OrdersView events={EVENTS} />)
  expect(await screen.findByText('Không có đơn nào khớp bộ lọc')).toBeInTheDocument()
})

test('answers of the booking questionnaire fold under their order', async () => {
  const answers = [{ label: 'Đồng ý điều khoản?', value: 'true' }, { label: 'Bạn đi cùng ai?', value: 'Bạn bè' }]
  response = { ...ORDERS, orders: ORDERS.orders.map((o) => (o.id === 'TNP9A4A8DA' ? { ...o, answers } : o)) }
  renderPage(<OrdersView events={EVENTS} />)
  await screen.findByText('TNP9A4A8DA')
  await userEvent.click(within(row('TNP9A4A8DA')).getByText('Câu trả lời (2)'))
  expect(within(row('TNP9A4A8DA')).getByText('Bạn đi cùng ai?')).toBeVisible()
  expect(within(row('TNP9A4A8DA')).getByText('Bạn bè')).toBeVisible()
  expect(within(row('TNK7QF29XM')).queryByText(/Câu trả lời/)).toBeNull() // đơn không có câu trả lời: không có mục này
})
