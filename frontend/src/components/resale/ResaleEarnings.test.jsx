import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import ResaleEarnings from './ResaleEarnings'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const EARN = {
  balance: { held: 90000, settled: 300000, pending: 50000, paid: 0, available: 250000 },
  ledger: [
    { id: 2, listingId: 'RL1', orderId: 'O2', eventTitle: 'Show đã diễn', qty: 2, gross: 400000, fee: 100000, net: 300000, status: 'settled', createdAt: '2026-11-08T10:00:00+07:00' },
    { id: 1, listingId: 'RL2', orderId: 'O1', eventTitle: 'Show sắp tới', qty: 1, gross: 120000, fee: 30000, net: 90000, status: 'held', createdAt: '2026-11-08T09:00:00+07:00' },
  ],
  withdrawals: [{ id: 1, amount: 50000, bankName: 'ACB', accountNo: '123456', accountName: 'A', status: 'pending', note: null, createdAt: '2026-11-08T11:00:00+07:00', processedAt: null }],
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
  expect(screen.getByRole('list', { name: 'Lịch sử rút tiền' })).toHaveTextContent('ACB')
})

test('withdraw posts to /resale/withdrawals and reloads', async () => {
  renderPage(<ResaleEarnings />)
  await userEvent.click(await screen.findByRole('button', { name: 'Rút về ngân hàng' }))
  await userEvent.type(screen.getByLabelText('Ngân hàng'), 'Vietcombank')
  await userEvent.type(screen.getByLabelText('Số tài khoản'), '0123456789')
  await userEvent.type(screen.getByLabelText('Tên chủ tài khoản'), 'NGUYEN VAN A')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }))
  expect(posted).toEqual([{ amount: 250000, bankName: 'Vietcombank', accountNo: '0123456789', accountName: 'NGUYEN VAN A' }])
  await userEvent.type(await screen.findByLabelText('Mã xác nhận'), '654321')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))
  expect(posted[1]).toEqual({ ...posted[0], code: '654321' })
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('withdraw button disabled under the minimum', async () => {
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/resale/earnings': { ...EARN, balance: { ...EARN.balance, available: 10000 } } }))
  renderPage(<ResaleEarnings />)
  expect(await screen.findByRole('button', { name: 'Rút về ngân hàng' })).toBeDisabled()
})
