import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import WithdrawalsView, { WithdrawDialog } from './WithdrawalsView'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const BALANCE = { settledNet: 570000, held: 190000, pending: 100000, paid: 0, available: 470000 }
const W = { id: 3, amount: 100000, bankName: 'Vietcombank', accountNo: '0123456789', accountName: 'CONG TY', status: 'rejected',
  note: 'Sai số tài khoản', createdAt: '2026-11-08T10:15:00+07:00', processedAt: '2026-11-08T12:00:00+07:00' }

beforeEach(() => {
  api.mockReset()
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] } }))
})

const wd = (data, extra = {}) => ({ data, error: '', loading: false, reload: vi.fn(), setData: vi.fn(), ...extra })

test('shows real balance and history with rejected reason', () => {
  renderPage(<WithdrawalsView wd={wd({ balance: BALANCE, withdrawals: [W] })} onWithdraw={() => {}} />)
  expect(screen.getByText('470.000 ₫')).toBeInTheDocument()
  expect(screen.getByText('190.000 ₫')).toBeInTheDocument()
  const row = screen.getByRole('list', { name: 'Lịch sử rút tiền' })
  expect(row).toHaveTextContent('Từ chối')
  expect(row).toHaveTextContent('Lý do: Sai số tài khoản')
})

test('empty history and disabled button when available < 50.000', () => {
  renderPage(<WithdrawalsView wd={wd({ balance: { ...BALANCE, available: 20000 }, withdrawals: [] })} onWithdraw={() => {}} />)
  expect(screen.getByText('Chưa có yêu cầu rút tiền nào')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Rút về ngân hàng' })).toBeDisabled()
})

test('error state has retry', async () => {
  const state = wd(null, { error: 'Máy chủ lỗi' })
  renderPage(<WithdrawalsView wd={state} onWithdraw={() => {}} />)
  await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(state.reload).toHaveBeenCalled()
})

test('dialog validates on the client before calling the API', async () => {
  renderPage(<WithdrawDialog available={470000} onClose={() => {}} onDone={() => {}} />)
  await userEvent.type(screen.getByLabelText('Số tài khoản'), '12ab')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))
  expect(screen.getByText('Số tài khoản chỉ gồm 6–20 chữ số')).toBeInTheDocument()
  expect(screen.getByText('Vui lòng nhập tên ngân hàng')).toBeInTheDocument()
  expect(api).not.toHaveBeenCalledWith('/organizer/withdrawals', expect.anything())
})

test('dialog sends the request and hands the result back', async () => {
  const result = { withdrawal: { ...W, status: 'pending' }, balance: BALANCE }
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/organizer/withdrawals': result }))
  const onDone = vi.fn()
  renderPage(<WithdrawDialog available={470000} onClose={() => {}} onDone={onDone} />)
  const amount = screen.getByLabelText('Số tiền (₫)')
  await userEvent.clear(amount)
  await userEvent.type(amount, '100000')
  await userEvent.type(screen.getByLabelText('Ngân hàng'), 'Vietcombank')
  await userEvent.type(screen.getByLabelText('Số tài khoản'), '0123456789')
  await userEvent.type(screen.getByLabelText('Tên chủ tài khoản'), 'CONG TY')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))
  expect(api).toHaveBeenCalledWith('/organizer/withdrawals', {
    method: 'POST',
    body: { amount: 100000, bankName: 'Vietcombank', accountNo: '0123456789', accountName: 'CONG TY' },
  })
  expect(onDone).toHaveBeenCalledWith(result)
})

test('409 from the server shows the message and asks parent to reload', async () => {
  api.mockImplementation(async (path) => {
    if (path === '/organizer/withdrawals') {
      const err = new Error('Số dư khả dụng không đủ')
      err.status = 409
      throw err
    }
    return path === '/orders' ? { orders: [] } : { user: null }
  })
  const onDone = vi.fn()
  renderPage(<WithdrawDialog available={470000} onClose={() => {}} onDone={onDone} />)
  await userEvent.type(screen.getByLabelText('Ngân hàng'), 'VCB')
  await userEvent.type(screen.getByLabelText('Số tài khoản'), '0123456789')
  await userEvent.type(screen.getByLabelText('Tên chủ tài khoản'), 'CONG TY')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Số dư khả dụng không đủ')
  expect(onDone).toHaveBeenCalledWith(null)
})

test('dialog is prefilled with the bank info saved in the event wizard', () => {
  const saved = { bankName: 'Vietcombank', accountNumber: '0123456789', accountHolder: 'CONG TY', branch: 'Hà Nội' }
  renderPage(<WithdrawDialog available={470000} defaults={saved} onClose={() => {}} onDone={() => {}} />)
  expect(screen.getByLabelText('Ngân hàng')).toHaveValue('Vietcombank')
  expect(screen.getByLabelText('Số tài khoản')).toHaveValue('0123456789')
  expect(screen.getByLabelText('Tên chủ tài khoản')).toHaveValue('CONG TY')
})
