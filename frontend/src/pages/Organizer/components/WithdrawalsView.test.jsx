import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import PayoutFlow from './PayoutFlow'
import WithdrawFlow from './WithdrawFlow'
import WithdrawalsView from './WithdrawalsView'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const BALANCE = { settledNet: 570000, held: 190000, pending: 100000, paid: 0, available: 470000 }
const ACCOUNT = { bankName: 'Vietcombank', last4: '6789', accountHolder: 'CONG TY' }
const W = { id: 3, code: 'RT-000003', amount: 100000, bankName: 'Vietcombank', accountNo: '0123456789', accountName: 'CONG TY', status: 'rejected',
  note: 'Sai số tài khoản', createdAt: '2026-11-08T10:15:00+07:00', processedAt: '2026-11-08T12:00:00+07:00' }
const EVENTS = [
  { eventId: 1, title: 'Futsal Cup', lastShowAt: '2026-11-01T19:30:00+07:00', revenue: 600000, fee: 30000, net: 570000, state: 'settled' },
  { eventId: 2, title: 'Đêm nhạc', lastShowAt: '2026-12-01T19:30:00+07:00', revenue: 200000, fee: 10000, net: 190000, state: 'held' },
]
const DATA = { balance: BALANCE, account: ACCOUNT, hasPassword: true, events: EVENTS, withdrawals: [W] }

const SENT = { codeSent: { email: 'bt***@x.vn', expiresIn: 600, resendIn: 30 } }
/** Lần đầu (chưa có mã) → gửi mã; có mã → kết quả */
const twoStep = (result) => (_p, { body }) => (body.code ? result : SENT)

beforeEach(() => {
  api.mockReset()
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] } }))
})

const wd = (data, extra = {}) => ({ data, error: '', loading: false, reload: vi.fn(), setData: vi.fn(), ...extra })

test('shows real balance and history with rejected reason', () => {
  renderPage(<WithdrawalsView wd={wd({ ...DATA, withdrawals: [W, { ...W, id: 4, code: 'RT-000004', status: 'paid', note: 'FT26364001' }] })} onWithdraw={() => {}} />)
  expect(screen.getByText('470.000 ₫')).toBeInTheDocument()
  const events = screen.getByRole('list', { name: 'Tiền theo từng sự kiện' })
  expect(events).toHaveTextContent('Futsal Cup')
  expect(events).toHaveTextContent('−30.000 ₫')
  const row = screen.getByRole('list', { name: 'Lịch sử rút tiền' })
  expect(row).toHaveTextContent('Từ chối')
  expect(row).toHaveTextContent('Lý do: Sai số tài khoản')
  expect(row).toHaveTextContent('Mã giao dịch ngân hàng: FT26364001')
  expect(row).toHaveTextContent('Nội dung chuyển khoản: RT000004')
  expect(row).toHaveTextContent('RT-000004')
  expect(row).not.toHaveTextContent('0123456789')
})

test('empty history and disabled button when available < 50.000', () => {
  renderPage(<WithdrawalsView wd={wd({ ...DATA, balance: { ...BALANCE, available: 20000 }, withdrawals: [] })} onWithdraw={() => {}} />)
  expect(screen.getByText('Chưa có yêu cầu rút tiền nào')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Rút về ngân hàng' })).toBeDisabled()
})

test('error state has retry', async () => {
  const state = wd(null, { error: 'Máy chủ lỗi' })
  renderPage(<WithdrawalsView wd={state} onWithdraw={() => {}} />)
  await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(state.reload).toHaveBeenCalled()
})

const show = (el) => renderPage(el, { path: '/ban-to-chuc', route: '/ban-to-chuc?muc=x' })
const press = (name) => userEvent.click(screen.getByRole('button', { name }))
const withdraw = (props = {}) => <WithdrawFlow balance={BALANCE} account={ACCOUNT} onExit={() => {}} onEditAccount={() => {}} onDone={() => {}} onStale={() => {}} {...props} />
const payout = (props = {}) => <PayoutFlow account={null} hasPassword pending={false} canWithdraw onExit={() => {}} onWithdraw={() => {}} onSaved={() => {}} {...props} />
const on = (path, value) => api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, [path]: value }))
const fillBank = async (number, again, holder) => {
  await userEvent.selectOptions(screen.getByLabelText('Ngân hàng'), 'ACB')
  await userEvent.type(screen.getByLabelText('Số tài khoản'), number)
  await userEvent.type(screen.getByLabelText('Nhập lại số tài khoản'), again)
  await userEvent.type(screen.getByLabelText(/Chủ tài khoản/), holder)
}

test('withdraw page: amount, review, emailed code, result; only amount and code are sent', async () => {
  const result = { withdrawal: { ...W, amount: 470000, status: 'pending' }, balance: { ...BALANCE, available: 0 } }
  on('/organizer/withdrawals', twoStep(result))
  const onDone = vi.fn()
  show(withdraw({ onDone }))
  const amount = screen.getByLabelText('Số tiền rút')
  fireEvent.change(amount, { target: { value: '40000' } })
  await press('Tiếp tục')
  expect(screen.getByText('Số tiền rút tối thiểu 50.000 ₫')).toBeInTheDocument()
  fireEvent.change(amount, { target: { value: '470.001' } })
  await press('Tiếp tục')
  expect(screen.getByText('Số dư khả dụng không đủ')).toBeInTheDocument()
  await press('Rút tất cả')
  expect(amount).toHaveValue('470.000')
  await press('Tiếp tục')
  const form = screen.getByRole('form', { name: 'Rút tiền về ngân hàng' })
  expect(form).toHaveTextContent('Kiểm tra yêu cầu rút')
  expect(form).toHaveTextContent('**** 6789')
  expect(api).not.toHaveBeenCalledWith('/organizer/withdrawals', expect.anything())
  await press('Gửi mã xác nhận')
  expect(api).toHaveBeenCalledWith('/organizer/withdrawals', { method: 'POST', body: { amount: 470000 } })
  const code = await screen.findByLabelText('Mã xác nhận')
  expect(form).toHaveTextContent('bt***@x.vn')
  expect(screen.getByRole('button', { name: /Gửi lại sau/ })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Rút 470.000 ₫' })).toBeDisabled()
  expect(onDone).not.toHaveBeenCalled()
  await userEvent.type(code, '123 456')
  await press('Rút 470.000 ₫')
  expect(api).toHaveBeenLastCalledWith('/organizer/withdrawals', { method: 'POST', body: { amount: 470000, code: '123456' } })
  expect(onDone).toHaveBeenCalledWith(result)
  const done = await screen.findByRole('region', { name: 'Đã gửi yêu cầu rút tiền' })
  expect(done).toHaveTextContent('RT-000003')
  expect(done).toHaveTextContent('tìm nội dung RT000003')
})

test('going back and forward reuses the code; changing the amount asks for a new one', async () => {
  on('/organizer/withdrawals', twoStep({}))
  const sent = () => api.mock.calls.filter(([p]) => p === '/organizer/withdrawals').length
  show(withdraw())
  await press('Rút tất cả')
  await press('Tiếp tục')
  await press('Gửi mã xác nhận')
  await screen.findByLabelText('Mã xác nhận')
  await press('Quay lại')
  await press('Gửi mã xác nhận')
  await screen.findByLabelText('Mã xác nhận')
  expect(sent()).toBe(1)
  await press('Quay lại')
  await press('Quay lại')
  fireEvent.change(await screen.findByLabelText('Số tiền rút'), { target: { value: '60000' } })
  await press('Tiếp tục')
  await press('Gửi mã xác nhận')
  await screen.findByLabelText('Mã xác nhận')
  expect(sent()).toBe(2)
  expect(api).toHaveBeenLastCalledWith('/organizer/withdrawals', { method: 'POST', body: { amount: 60000 } })
})

test('opening a later step directly falls back to the first one', () => {
  renderPage(withdraw(), { path: '/ban-to-chuc', route: '/ban-to-chuc?muc=withdraw&buoc=3' })
  expect(screen.getByLabelText('Số tiền rút')).toBeInTheDocument()
  expect(screen.queryByLabelText('Mã xác nhận')).toBeNull()
})

test('a wrong code keeps the code step open; 409 returns to the amount and reloads', async () => {
  let status = 400
  on('/organizer/withdrawals', (_p, { body }) => {
    if (!body.code) return SENT
    throw Object.assign(new Error(status === 400 ? 'Mã xác nhận không đúng, còn 4 lần thử' : 'Số dư khả dụng không đủ'), { status })
  })
  const onStale = vi.fn()
  show(withdraw({ onStale }))
  await press('Rút tất cả')
  await press('Tiếp tục')
  await press('Gửi mã xác nhận')
  await userEvent.type(await screen.findByLabelText('Mã xác nhận'), '000000')
  await press('Rút 470.000 ₫')
  expect(await screen.findByRole('alert')).toHaveTextContent('còn 4 lần thử')
  expect(screen.getByLabelText(/Mã xác nhận/)).toHaveValue('000000')
  expect(onStale).not.toHaveBeenCalled()
  status = 409
  await press('Rút 470.000 ₫')
  expect(await screen.findByLabelText('Số tiền rút')).toBeInTheDocument()
  expect(screen.getByRole('alert')).toHaveTextContent('Số dư khả dụng không đủ')
  expect(onStale).toHaveBeenCalled()
})

test('withdraw page without an account or enough balance explains what to do', async () => {
  const onEditAccount = vi.fn()
  const { unmount } = show(withdraw({ account: null, onEditAccount }))
  await press('Thêm tài khoản')
  expect(onEditAccount).toHaveBeenCalled()
  unmount()
  show(withdraw({ balance: { ...BALANCE, available: 20000 } }))
  expect(screen.getByText('Chưa đủ số dư để rút')).toBeInTheDocument()
})

test('account page needs matching numbers, the password and the code, and cleans the name', async () => {
  const saved = { hasPassword: true, account: { bankName: 'ACB', last4: '4321', accountHolder: 'CONG TY DAI PHAT' } }
  on('/organizer/payout', twoStep(saved))
  const onSaved = vi.fn()
  show(payout({ onSaved }))
  await fillBank('9876 54321', '987654322', 'Công ty Đại Phát')
  await press('Tiếp tục')
  expect(screen.getByText('Hai lần nhập số tài khoản chưa giống nhau')).toBeInTheDocument()
  const again = screen.getByLabelText(/Nhập lại số tài khoản/)
  await userEvent.clear(again)
  await userEvent.type(again, '987654321')
  await press('Tiếp tục')
  expect(screen.getByRole('form')).toHaveTextContent('9876 5432 1')
  await press('Gửi mã xác nhận')
  expect(screen.getByText('Vui lòng nhập mật khẩu')).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText(/Mật khẩu/), 'matkhau1')
  await press('Gửi mã xác nhận')
  expect(api).toHaveBeenCalledWith('/organizer/payout', {
    method: 'PUT', body: { bankName: 'ACB', accountNumber: '987654321', accountHolder: 'CONG TY DAI PHAT', password: 'matkhau1' },
  })
  expect(onSaved).not.toHaveBeenCalled()
  await userEvent.type(await screen.findByLabelText('Mã xác nhận'), '123456')
  await press('Lưu tài khoản')
  expect(api.mock.lastCall[1].body.code).toBe('123456')
  expect(onSaved).toHaveBeenCalledWith(saved)
  expect(await screen.findByRole('region', { name: 'Đã lưu tài khoản nhận tiền' })).toHaveTextContent('**** 4321')
})

test('account locked while a request is pending, on the overview and on its own page', () => {
  const { unmount } = renderPage(<WithdrawalsView wd={wd(DATA)} onWithdraw={() => {}} />)
  expect(screen.getByRole('button', { name: 'Thay đổi' })).toBeDisabled()
  unmount()
  show(payout({ account: ACCOUNT, pending: true }))
  expect(screen.getByText('Chưa đổi được tài khoản lúc này')).toBeInTheDocument()
  expect(screen.queryByRole('form')).toBeNull()
})

test('Google accounts are not asked for a password', async () => {
  show(payout({ hasPassword: false }))
  await fillBank('123456', '123456', 'An')
  await press('Tiếp tục')
  expect(screen.getByRole('button', { name: 'Gửi mã xác nhận' })).toBeEnabled()
  expect(screen.queryByLabelText(/Mật khẩu/)).toBeNull()
})

test('409 while saving the account returns to the first step with the reason', async () => {
  on('/organizer/payout', (_p, { body }) => {
    if (!body.code) return SENT
    throw Object.assign(new Error('Đang có yêu cầu rút chờ xử lý'), { status: 409 })
  })
  show(payout({ hasPassword: false }))
  await fillBank('123456', '123456', 'An')
  await press('Tiếp tục')
  await press('Gửi mã xác nhận')
  await userEvent.type(await screen.findByLabelText('Mã xác nhận'), '123456')
  await press('Lưu tài khoản')
  expect(await screen.findByLabelText('Nhập lại số tài khoản')).toBeInTheDocument()
  expect(screen.getByRole('alert')).toHaveTextContent('Đang có yêu cầu rút chờ xử lý')
  expect(screen.getByRole('button', { name: 'Huỷ' })).toBeInTheDocument()
})
