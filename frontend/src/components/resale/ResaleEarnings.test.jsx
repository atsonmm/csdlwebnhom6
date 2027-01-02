import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import ResaleWithdrawPage, { ResalePayoutPage } from '@/pages/Resale/ResaleWithdrawPage'
import ResaleEarnings from './ResaleEarnings'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const EARN = {
  hasPassword: true,
  account: { bankName: 'Vietcombank', last4: '6789', accountHolder: 'NGUYEN VAN A' },
  balance: { held: 90000, settled: 300000, pending: 50000, paid: 0, available: 250000 },
  ledger: [
    { id: 2, listingId: 'RL1', orderId: 'O2', eventTitle: 'Show đã diễn', qty: 2, gross: 400000, fee: 100000, net: 300000, status: 'settled', createdAt: '2026-11-08T10:00:00+07:00' },
    { id: 1, listingId: 'RL2', orderId: 'O1', eventTitle: 'Show sắp tới', qty: 1, gross: 120000, fee: 30000, net: 90000, status: 'held', createdAt: '2026-11-08T09:00:00+07:00' },
  ],
  withdrawals: [{ id: 1, code: 'RB-000001', amount: 50000, bankName: 'ACB', accountNo: '123456', accountName: 'A', status: 'pending', note: null, createdAt: '2026-11-08T11:00:00+07:00', processedAt: null }],
}

let posted
beforeEach(() => {
  posted = []
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/resale/earnings': EARN,
    '/resale/withdrawals': (path, opts) => {
      posted.push(opts.body)
      if (!opts.body.code) return { codeSent: { email: 'an***@x.vn', expiresIn: 600, resendIn: 30 } }
      return { withdrawal: { ...EARN.withdrawals[0], id: 2, amount: opts.body.amount }, balance: EARN.balance }
    },
  }))
})

test('shows balance buckets, ledger and withdrawal history', async () => {
  renderPage(<ResaleEarnings />)
  expect(await screen.findByText('Show đã diễn')).toBeInTheDocument()
  expect(screen.getByText('Show sắp tới')).toBeInTheDocument()
  expect(screen.getAllByText('250.000 ₫').length).toBeGreaterThan(0) // rút được
  expect(screen.getAllByText('90.000 ₫').length).toBeGreaterThan(0) // đang giữ
  expect(screen.getByRole('list', { name: 'Lịch sử rút tiền' })).toHaveTextContent('RB-000001')
})

test('withdraw opens its own page: details, review, code, result', async () => {
  api.mockImplementation(fakeApi({
    '/auth/me': { user: { id: 1, name: 'An', email: 'an@x.vn', role: 'customer' } },
    '/orders': { orders: [] },
    '/resale/earnings': EARN,
    '/resale/withdrawals': (path, opts) => {
      posted.push(opts.body)
      return opts.body.code ? { withdrawal: { ...EARN.withdrawals[0], id: 2, amount: opts.body.amount }, balance: EARN.balance } : { codeSent: { email: 'an***@x.vn', expiresIn: 600, resendIn: 30 } }
    },
  }))
  renderPage(<ResaleEarnings />, { path: '/ban-lai-ve', route: '/ban-lai-ve', also: [['/ban-lai-ve/rut-tien', <ResaleWithdrawPage key="r" />]] })
  await userEvent.click(await screen.findByRole('link', { name: 'Rút về ngân hàng' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Tiếp tục' }))
  expect(screen.getByText('Số tiền rút tối thiểu 50.000 ₫')).toBeInTheDocument()
  expect(screen.queryByLabelText(/^Số tài khoản/)).toBeNull() // không gõ lại tài khoản
  await userEvent.click(screen.getByRole('button', { name: 'Rút tất cả' }))
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  expect(posted).toEqual([])
  await userEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }))
  expect(posted).toEqual([{ amount: 250000 }])
  await userEvent.type(await screen.findByLabelText('Mã xác nhận'), '654321')
  await userEvent.click(screen.getByRole('button', { name: 'Rút 250.000 ₫' }))
  expect(posted[1]).toEqual({ ...posted[0], code: '654321' })
  expect(await screen.findByRole('region', { name: 'Đã gửi yêu cầu rút tiền' })).toHaveTextContent('RB-000001')
})

test('withdraw button disabled under the minimum', async () => {
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/resale/earnings': { ...EARN, balance: { ...EARN.balance, available: 10000 } } }))
  renderPage(<ResaleEarnings />)
  expect(await screen.findByRole('button', { name: 'Rút về ngân hàng' })).toBeDisabled()
})

test('without a saved account: withdraw is off, then the account page saves one', async () => {
  const puts = []
  api.mockImplementation(fakeApi({
    '/auth/me': { user: { id: 1, name: 'An', email: 'an@x.vn', role: 'customer' } },
    '/orders': { orders: [] },
    '/resale/earnings': { ...EARN, account: null, balance: { ...EARN.balance, pending: 0 } },
    '/resale/payout': (path, opts) => {
      puts.push(opts.body)
      return opts.body.code ? { hasPassword: true, account: EARN.account } : { codeSent: { email: 'an***@x.vn', expiresIn: 600, resendIn: 30 } }
    },
  }))
  renderPage(<ResaleEarnings />, { path: '/ban-lai-ve', route: '/ban-lai-ve', also: [['/ban-lai-ve/tai-khoan', <ResalePayoutPage key="a" />]] })
  expect(await screen.findByText('Thêm tài khoản nhận tiền trước khi rút.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Rút về ngân hàng' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Thêm tài khoản' }))
  await userEvent.selectOptions(await screen.findByLabelText(/Ngân hàng/), 'Vietcombank')
  await userEvent.type(screen.getByLabelText(/^Số tài khoản/), '0123456789')
  await userEvent.type(screen.getByLabelText(/Nhập lại số tài khoản/), '0123456789')
  await userEvent.type(screen.getByLabelText(/Chủ tài khoản/), 'Nguyễn Văn A')
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  await userEvent.type(screen.getByLabelText(/Mật khẩu TicketNow/), 'matkhau1')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }))
  await userEvent.type(await screen.findByLabelText('Mã xác nhận'), '654321')
  await userEvent.click(screen.getByRole('button', { name: 'Lưu tài khoản' }))
  expect(puts[1]).toEqual({ bankName: 'Vietcombank', accountNumber: '0123456789', accountHolder: 'NGUYEN VAN A', password: 'matkhau1', code: '654321' })
  expect(await screen.findByRole('region', { name: 'Đã lưu tài khoản nhận tiền' })).toBeInTheDocument()
})
