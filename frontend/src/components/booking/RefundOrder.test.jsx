import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import MyTicketsPage from '@/pages/MyTickets/MyTicketsPage'
import OrderDetailPage from '@/pages/MyTickets/OrderDetailPage'
import { api } from '@/services/api'
import { customerOrder } from '@/test/customerOrder'
import { fakeApi, renderPage } from '@/test/renderApp'

vi.mock('@/services/api', () => ({ api: vi.fn() }))
const PATH = '/orders/TNP9A4A8DA/refund-request'
const ASK = { name: 'Yêu cầu hoàn tiền' }
const WAITING = { status: 'pending', reason: 'date_changed', amount: 900000, bankName: 'Vietcombank', last4: '6789', note: null, createdAt: '2026-12-01T10:00:00+07:00' }
const k = customerOrder().tickets[0]
let orders
let answer

beforeEach(() => {
  orders = [customerOrder()]
  answer = () => ({})
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: { id: 1, name: 'A', email: 'a@x.vn', role: 'customer' } },
    '/orders': () => ({ orders: structuredClone(orders) }), '/orders/holds': { holds: [] }, [PATH]: () => answer(),
  }))
})
const open = () => renderPage(<OrderDetailPage />, { path: '/ve-cua-toi/:orderId', route: '/ve-cua-toi/TNP9A4A8DA' })

test('sends the reason and bank account, then shows the waiting state', async () => {
  answer = () => { orders = [customerOrder({ refundRequest: WAITING })]; return { refundRequest: WAITING } }
  open()
  await userEvent.click(await screen.findByRole('button', ASK))
  const form = within(screen.getByRole('dialog'))
  const submit = form.getByRole('button', { name: 'Gửi yêu cầu' })
  await userEvent.click(form.getByRole('radio', { name: /đổi ngày/ }))
  await userEvent.type(form.getByLabelText(/Mô tả cụ thể/), 'Ngày mới tôi bận đi công tác')
  await userEvent.selectOptions(form.getByLabelText('Ngân hàng'), form.getAllByRole('option')[1])
  await userEvent.type(form.getByLabelText('Số tài khoản'), '0123 456 789')
  await userEvent.type(form.getByLabelText(/Nhập lại số tài khoản/), '0123456780')
  await userEvent.type(form.getByLabelText(/Chủ tài khoản/), 'Nguyễn Văn A')
  expect(submit).toBeDisabled() // hai lần nhập khác nhau
  expect(form.getByText('Hai lần nhập số tài khoản chưa giống nhau')).toBeInTheDocument()
  await userEvent.type(form.getByLabelText(/Nhập lại số tài khoản/), '{Backspace}9')
  await userEvent.click(submit)
  expect(api).toHaveBeenCalledWith(PATH, { method: 'POST', body: expect.objectContaining({
    reason: 'date_changed', detail: 'Ngày mới tôi bận đi công tác', accountNo: '0123456789', accountName: 'NGUYEN VAN A' }) })
  expect(await screen.findByText('Yêu cầu hoàn tiền đang chờ duyệt')).toBeInTheDocument()
  expect(screen.queryByRole('button', ASK)).toBeNull()
})

test('a waiting request can be withdrawn', async () => {
  orders = [customerOrder({ refundRequest: WAITING })]
  answer = () => { orders = [customerOrder()]; return { ok: true } }
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Rút yêu cầu' }))
  expect(api).toHaveBeenCalledWith(PATH, { method: 'DELETE' })
  expect(await screen.findByRole('button', ASK)).toBeInTheDocument()
})

test('a rejected request shows why and can be sent again', async () => {
  orders = [customerOrder({ refundRequest: { ...WAITING, status: 'rejected', note: 'Lý do cá nhân' } })]
  open()
  expect(await screen.findByText(/Lý do cá nhân/)).toBeInTheDocument()
  expect(screen.getByRole('button', ASK)).toBeInTheDocument()
})

test('no request for gifts, resold orders, free orders, past shows or used tickets', async () => {
  const past = new Date(Date.now() - 3600_000).toISOString()
  for (const over of [{ kind: 'gift', total: 0 }, { kind: 'resale' }, { total: 0 }, { start: past }, { status: 'refunded' }, { tickets: [{ ...k, checkedInAt: past }] }]) {
    orders = [customerOrder(over)]
    const { unmount } = open()
    await screen.findByText('Hạng vé')
    expect(screen.queryByRole('button', ASK)).toBeNull()
    unmount()
  }
})

test('tickets of a waiting order hide their code and actions', async () => {
  orders = [customerOrder({ refundRequest: WAITING })]
  renderPage(<MyTicketsPage />)
  await waitFor(() => expect(screen.getAllByText('Chờ hoàn tiền').length).toBeGreaterThan(0))
  expect(screen.queryByText(k.code)).toBeNull()
  for (const name of ['Hiện mã', 'Tặng vé', 'Tải ảnh vé']) expect(screen.queryByRole('button', { name })).toBeNull()
  expect(screen.getByRole('link', { name: 'Xem yêu cầu' })).toHaveAttribute('href', '/ve-cua-toi/TNP9A4A8DA')
})
