import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import FinanceView from './FinanceView'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const RESALE = { id: 5, amount: 80000, bankName: 'ACB', accountNo: '9876543210', accountName: 'NGUYEN VAN A', status: 'pending',
  note: null, createdAt: '2026-11-08T10:15:00+07:00', processedAt: null, userName: 'Khách Bán Lại', userId: 9, userAvailable: 120000 }
const PENDING = { id: 3, amount: 100000, bankName: 'Vietcombank', accountNo: '0123456789', accountName: 'CONG TY', status: 'pending',
  note: null, createdAt: '2026-11-08T10:15:00+07:00', processedAt: null, orgName: 'Công ty Fixture', organizerId: 7, orgAvailable: 370000, covered: true, orgBalance: { settledNet: 570000, held: 0, pending: 150000, paid: 50000, available: 370000 }, code: 'RT-000003',
  transfer: { memo: 'RT000003', qr: 'QR-RT000003' } }

let decided
beforeEach(() => {
  decided = []
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/admin/withdrawals?status=pending': () => ({ withdrawals: decided.length ? [] : [PENDING] }),
    '/admin/withdrawals?status=paid': { withdrawals: [] },
    '/admin/resale-withdrawals?status=pending': { withdrawals: [RESALE] },
    '/admin/resale-withdrawals/5/decide': (path, opts) => {
      decided.push(opts.body)
      return { withdrawal: { ...RESALE, status: opts.body.decision } }
    },
    '/admin/withdrawals/3/decide': (path, opts) => {
      decided.push(opts.body)
      return { withdrawal: { ...PENDING, status: opts.body.decision } }
    },
  }))
})

test('lists pending requests with organizer balance', async () => {
  renderPage(<FinanceView />)
  const list = await screen.findByRole('list', { name: 'Yêu cầu rút tiền' })
  expect(list).toHaveTextContent('Công ty Fixture')
  expect(list).toHaveTextContent('100.000 ₫')
  expect(list).toHaveTextContent('Số dư còn lại của BTC sau yêu cầu này: 370.000 ₫')
})

test('pay an organizer: QR + memo, two taps without typing, then list reloads to empty', async () => {
  const onChanged = vi.fn()
  renderPage(<FinanceView onChanged={onChanged} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Chuyển tiền' }))
  expect(screen.getByRole('img', { name: 'Mã QR chuyển khoản RT-000003' })).toHaveAttribute('data-qr-value', 'QR-RT000003')
  expect(screen.getByText('RT000003')).toBeInTheDocument()
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(decided).toEqual([]) // mở khối chuyển tiền chưa ghi nhận gì
  const voucher = screen.getByRole('region', { name: 'Phiếu chi RT-000003' })
  expect(voucher).toHaveTextContent('Đã chuyển trước đó−50.000 ₫')
  expect(voucher).toHaveTextContent('Yêu cầu khác đang chờ−50.000 ₫')
  expect(voucher).toHaveTextContent('Còn lại sau khi chuyển370.000 ₫')
  await userEvent.click(screen.getByRole('button', { name: 'Tôi đã chuyển khoản' }))
  expect(decided).toEqual([])
  expect(screen.getByRole('alertdialog')).toHaveTextContent('100.000 ₫ đến CONG TY')
  await userEvent.click(screen.getByRole('button', { name: 'Xác nhận đã chuyển' }))
  expect(decided).toEqual([{ decision: 'paid' }])
  expect(await screen.findByText('Không có yêu cầu nào chờ xử lý.')).toBeInTheDocument()
  expect(onChanged).toHaveBeenCalled()
})

test('reject needs a reason of at least 3 characters', async () => {
  renderPage(<FinanceView />)
  await userEvent.click(await screen.findByRole('button', { name: 'Từ chối' }))
  const confirm = screen.getByRole('button', { name: 'Xác nhận từ chối' })
  expect(confirm).toBeDisabled()
  await userEvent.type(screen.getByLabelText('Lý do từ chối'), 'Sai STK')
  await userEvent.click(confirm)
  expect(decided).toEqual([{ decision: 'rejected', note: 'Sai STK' }])
})

test('status filter queries the API', async () => {
  renderPage(<FinanceView />)
  await screen.findByRole('list', { name: 'Yêu cầu rút tiền' })
  await userEvent.click(within(screen.getAllByRole('tablist')[1]).getByRole('tab', { name: 'Đã chuyển' }))
  expect(await screen.findByText('Không có yêu cầu nào.')).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith('/admin/withdrawals?status=paid')
})

test('Bán lại vé tab lists resale sellers and decides via resale endpoint', async () => {
  renderPage(<FinanceView />)
  await userEvent.click(await screen.findByRole('tab', { name: 'Bán lại vé' }))
  const list = await screen.findByRole('list', { name: 'Yêu cầu rút tiền' })
  expect(list).toHaveTextContent('Khách Bán Lại')
  expect(list).toHaveTextContent('Khả dụng hiện tại: 120.000 ₫')
  await userEvent.click(screen.getByRole('button', { name: 'Đã chuyển' }))
  expect(decided).toEqual([{ decision: 'paid' }])
  expect(api).toHaveBeenCalledWith('/admin/resale-withdrawals/5/decide', expect.objectContaining({ method: 'POST' }))
})

test('refund requests: reason is shown, approving asks once more, no balance line', async () => {
  const REFUND = { id: 8, orderId: 'TNP9A4A8DA', userName: 'Lê Thu Hà', eventTitle: 'Đêm Nhạc', startsAt: '2027-02-01T19:30:00+07:00', reason: 'date_changed',
    detail: 'Ngày mới tôi bận', amount: 900000, bankName: 'ACB', accountNo: '9876543210', accountName: 'LE THU HA', status: 'pending', note: null,
    createdAt: '2026-12-08T10:15:00+07:00', processedAt: null }
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null }, '/orders': { orders: [] },
    '/admin/refund-requests?status=pending': () => ({ refunds: decided.length ? [] : [REFUND] }),
    '/admin/refund-requests/8/decide': (path, opts) => { decided.push(opts.body); return { id: 8, status: 'paid' } },
  }))
  renderPage(<FinanceView refunds />)
  const list = await screen.findByRole('list', { name: 'Yêu cầu hoàn tiền' })
  for (const text of ['TNP9A4A8DA', 'Sự kiện đổi ngày', 'Ngày mới tôi bận', '9876543210']) expect(list).toHaveTextContent(text)
  expect(list).not.toHaveTextContent('Khả dụng')
  expect(screen.queryByRole('button', { name: 'Ban tổ chức' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Đã hoàn tiền' }))
  expect(decided).toEqual([])
  expect(screen.getByRole('alertdialog')).toHaveTextContent('LE THU HA')
  await userEvent.click(screen.getByRole('button', { name: 'Xác nhận đã hoàn' }))
  expect(decided).toEqual([{ decision: 'paid' }])
  expect(await screen.findByText('Không có yêu cầu nào chờ xử lý.')).toBeInTheDocument()
})
