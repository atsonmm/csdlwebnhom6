import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import BankLedgerView from './BankLedgerView'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const TX = { id: 4, amount: 2000, content: 'TNHOLD0001 ck', reference: 'FT1', status: 'short', receivedAt: '2026-12-30T10:15:00+07:00', orderId: 'TNHOLD0001',
  orderStatus: 'expired', buyer: { name: 'Khách A', email: 'a@x.vn', phone: null }, resolution: null, resolvedAt: null, resolvedBy: null, note: null }
let sent
let conflict
beforeEach(() => {
  sent = []
  conflict = false
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/admin/bank-transactions?status=open&page=1': () => (sent.length
      ? { items: [], total: 0, page: 1, pageSize: 20, openCount: 0, openAmount: 0 }
      : { items: [TX], total: 1, page: 1, pageSize: 20, openCount: 1, openAmount: 2000 }),
    '/admin/bank-transactions/4/resolve': (p, o) => {
      sent.push(o.body)
      if (conflict) throw Object.assign(new Error('Giao dịch này đã được xử lý'), { status: 409 })
      return { transaction: { ...TX, resolution: o.body.resolution } }
    },
  }))
})

test('shows why no ticket was issued, who paid and the amount still open', async () => {
  renderPage(<BankLedgerView />)
  const list = await screen.findByRole('list', { name: 'Giao dịch chuyển khoản' })
  expect(list).toHaveTextContent('2.000 ₫ · Chuyển thiếu tiền')
  expect(list).toHaveTextContent('đơn TNHOLD0001')
  expect(list).toHaveTextContent('a@x.vn')
  expect(screen.getByText(/Đang chờ xử lý: 1 khoản/)).toBeInTheDocument()
})

test('marking as refunded needs a note, then the list reloads', async () => {
  const onChanged = vi.fn()
  renderPage(<BankLedgerView onChanged={onChanged} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Đã hoàn tiền…' }))
  const ok = screen.getByRole('button', { name: 'Xác nhận đã hoàn' })
  expect(ok).toBeDisabled()
  await userEvent.type(screen.getByLabelText('Ghi chú xử lý'), 'Hoàn qua BIDV')
  await userEvent.click(ok)
  expect(sent).toEqual([{ resolution: 'refunded', note: 'Hoàn qua BIDV' }])
  expect(await screen.findByText('Không có khoản tiền nào cần xử lý.')).toBeInTheDocument()
  expect(onChanged).toHaveBeenCalled()
})

test('already handled by another admin: message and reload', async () => {
  conflict = true
  renderPage(<BankLedgerView />)
  await userEvent.click(await screen.findByRole('button', { name: 'Bỏ qua…' }))
  await userEvent.type(screen.getByLabelText('Ghi chú xử lý'), 'tiền riêng')
  await userEvent.click(screen.getByRole('button', { name: 'Xác nhận bỏ qua' }))
  expect(await screen.findByText('Giao dịch này đã được xử lý')).toBeInTheDocument()
  expect(await screen.findByText('Không có khoản tiền nào cần xử lý.')).toBeInTheDocument()
})

test('resolving the last item of the last page goes back to the page that still has items', async () => {
  const page = (items, n, total) => ({ items, total, page: n, pageSize: 20, openCount: total, openAmount: total * 2000 })
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/admin/bank-transactions?status=open&page=1': () => page([{ ...TX, id: 9, content: 'khoản ở trang 1' }], 1, sent.length ? 20 : 21),
    '/admin/bank-transactions?status=open&page=2': () => (sent.length ? page([], 2, 20) : page([TX], 2, 21)),
    '/admin/bank-transactions/4/resolve': (p, o) => (sent.push(o.body), {}),
  }))
  renderPage(<BankLedgerView />)
  await userEvent.click(await screen.findByRole('button', { name: 'Sau' }))
  await screen.findByText(/TNHOLD0001 ck/)
  await userEvent.click(screen.getByRole('button', { name: 'Bỏ qua…' }))
  await userEvent.type(screen.getByLabelText('Ghi chú xử lý'), 'tiền riêng')
  await userEvent.click(screen.getByRole('button', { name: 'Xác nhận bỏ qua' }))
  expect(await screen.findByText(/khoản ở trang 1/)).toBeInTheDocument()
  expect(screen.queryByText('Không có khoản tiền nào cần xử lý.')).toBeNull()
})
