import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import OrgWithdrawDialog from './OrgWithdrawDialog'
import WithdrawalsView, { WithdrawDialog } from './WithdrawalsView'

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

test('dialog validates on the client before calling the API', async () => {
  renderPage(<WithdrawDialog endpoint="/resale/withdrawals" available={470000} onClose={() => {}} onDone={() => {}} />)
  await userEvent.type(screen.getByLabelText('Số tài khoản'), '12ab')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }))
  expect(screen.getByText('Số tài khoản chỉ gồm 6–20 chữ số')).toBeInTheDocument()
  expect(screen.getByText('Vui lòng nhập tên ngân hàng')).toBeInTheDocument()
  expect(api).not.toHaveBeenCalledWith('/resale/withdrawals', expect.anything())
})

test('dialog sends the request and hands the result back', async () => {
  const result = { withdrawal: { ...W, status: 'pending' }, balance: BALANCE }
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/resale/withdrawals': twoStep(result) }))
  const onDone = vi.fn()
  renderPage(<WithdrawDialog endpoint="/resale/withdrawals" available={470000} onClose={() => {}} onDone={onDone} />)
  const amount = screen.getByLabelText('Số tiền (₫)')
  await userEvent.clear(amount)
  await userEvent.type(amount, '100000')
  await userEvent.type(screen.getByLabelText('Ngân hàng'), 'Vietcombank')
  await userEvent.type(screen.getByLabelText('Số tài khoản'), '0123456789')
  await userEvent.type(screen.getByLabelText('Tên chủ tài khoản'), 'CONG TY')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }))
  expect(api).toHaveBeenCalledWith('/resale/withdrawals', {
    method: 'POST',
    body: { amount: 100000, bankName: 'Vietcombank', accountNo: '0123456789', accountName: 'CONG TY' },
  })
  expect(onDone).not.toHaveBeenCalled()
  await userEvent.type(await screen.findByLabelText('Mã xác nhận'), '123456')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))
  expect(api).toHaveBeenLastCalledWith('/resale/withdrawals', {
    method: 'POST',
    body: { amount: 100000, bankName: 'Vietcombank', accountNo: '0123456789', accountName: 'CONG TY', code: '123456' },
  })
  expect(onDone).toHaveBeenCalledWith(result)
})

test('409 from the server shows the message and asks parent to reload', async () => {
  api.mockImplementation(async (path) => {
    if (path === '/resale/withdrawals') {
      const err = new Error('Số dư khả dụng không đủ')
      err.status = 409
      throw err
    }
    return path === '/orders' ? { orders: [] } : { user: null }
  })
  const onDone = vi.fn()
  renderPage(<WithdrawDialog endpoint="/resale/withdrawals" available={470000} onClose={() => {}} onDone={onDone} />)
  await userEvent.type(screen.getByLabelText('Ngân hàng'), 'VCB')
  await userEvent.type(screen.getByLabelText('Số tài khoản'), '0123456789')
  await userEvent.type(screen.getByLabelText('Tên chủ tài khoản'), 'CONG TY')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Số dư khả dụng không đủ')
  expect(onDone).toHaveBeenCalledWith(null)
})

test('organizer withdraws: amount, review, emailed code; only amount and code are sent', async () => {
  const result = { withdrawal: { ...W, status: 'pending' }, balance: BALANCE }
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/organizer/withdrawals': twoStep(result) }))
  const onDone = vi.fn()
  renderPage(<OrgWithdrawDialog available={470000} account={ACCOUNT} onClose={() => {}} onDone={onDone} />)
  const amount = screen.getByLabelText('Số tiền rút')
  fireEvent.change(amount, { target: { value: '40000' } })
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  expect(screen.getByText('Số tiền rút tối thiểu 50.000 ₫')).toBeInTheDocument()
  fireEvent.change(amount, { target: { value: '470.001' } })
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  expect(screen.getByText('Số dư khả dụng không đủ')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Rút tất cả' }))
  expect(amount).toHaveValue('470.000')
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveTextContent('Kiểm tra yêu cầu rút')
  expect(dialog).toHaveTextContent('Vietcombank')
  expect(dialog).toHaveTextContent('**** 6789')
  expect(api).not.toHaveBeenCalledWith('/organizer/withdrawals', expect.anything())
  await userEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }))
  expect(api).toHaveBeenCalledWith('/organizer/withdrawals', { method: 'POST', body: { amount: 470000 } })
  const code = await screen.findByLabelText('Mã xác nhận')
  expect(dialog).toHaveTextContent('bt***@x.vn')
  expect(screen.getByRole('button', { name: /Gửi lại sau/ })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Rút 470.000 ₫' })).toBeDisabled()
  expect(onDone).not.toHaveBeenCalled()
  await userEvent.type(code, '123 456')
  await userEvent.click(screen.getByRole('button', { name: 'Rút 470.000 ₫' }))
  expect(api).toHaveBeenLastCalledWith('/organizer/withdrawals', { method: 'POST', body: { amount: 470000, code: '123456' } })
  expect(onDone).toHaveBeenCalledWith(result)
})

test('a wrong code keeps the code step open and shows the reason', async () => {
  api.mockImplementation(async (path, opts) => {
    if (path !== '/organizer/withdrawals') return path === '/orders' ? { orders: [] } : { user: null }
    if (!opts.body.code) return SENT
    throw Object.assign(new Error('Mã xác nhận không đúng, còn 4 lần thử'), { status: 400 })
  })
  const onDone = vi.fn()
  renderPage(<OrgWithdrawDialog available={470000} account={ACCOUNT} onClose={() => {}} onDone={onDone} />)
  await userEvent.click(screen.getByRole('button', { name: 'Rút tất cả' }))
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  await userEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }))
  await userEvent.type(await screen.findByLabelText('Mã xác nhận'), '000000')
  await userEvent.click(screen.getByRole('button', { name: 'Rút 470.000 ₫' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('còn 4 lần thử')
  expect(screen.getByRole('textbox')).toHaveValue('000000')
  expect(onDone).not.toHaveBeenCalled()
})

test('no saved account: cannot withdraw; saving one needs the password and cleans the name', async () => {
  const saved = { hasPassword: true, account: { bankName: 'ACB', last4: '4321', accountHolder: 'CONG TY DAI PHAT' } }
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/organizer/payout': twoStep(saved) }))
  const state = wd({ ...DATA, account: null, balance: { ...BALANCE, pending: 0 } })
  const onAccountSaved = vi.fn()
  renderPage(<WithdrawalsView wd={state} onWithdraw={() => {}} onAccountSaved={onAccountSaved} />)
  expect(screen.getByRole('button', { name: 'Rút về ngân hàng' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Thêm tài khoản' }))
  await userEvent.selectOptions(screen.getByLabelText('Ngân hàng'), 'ACB')
  await userEvent.type(screen.getByLabelText('Số tài khoản'), '9876 54321')
  await userEvent.type(screen.getByLabelText(/Nhập lại số tài khoản/), '987654322')
  await userEvent.type(screen.getByLabelText(/Chủ tài khoản/), 'Công ty Đại Phát')
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  const again = screen.getByLabelText(/Nhập lại số tài khoản/)
  expect(screen.getByText('Hai lần nhập số tài khoản chưa giống nhau')).toBeInTheDocument()
  await userEvent.clear(again)
  await userEvent.type(again, '987654321')
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('9876 5432 1')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }))
  expect(screen.getByText('Vui lòng nhập mật khẩu')).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText(/Mật khẩu/), 'matkhau1')
  await userEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }))
  expect(api).toHaveBeenCalledWith('/organizer/payout', {
    method: 'PUT', body: { bankName: 'ACB', accountNumber: '987654321', accountHolder: 'CONG TY DAI PHAT', password: 'matkhau1' },
  })
  expect(onAccountSaved).not.toHaveBeenCalled()
  await userEvent.type(await screen.findByLabelText('Mã xác nhận'), '123456')
  await userEvent.click(screen.getByRole('button', { name: 'Lưu tài khoản' }))
  expect(api.mock.lastCall[1].body.code).toBe('123456')
  expect(onAccountSaved).toHaveBeenCalled()
  expect(state.setData.mock.calls[0][0](DATA).account).toEqual(saved.account)
})

test('account locked while a request is pending; Google accounts are not asked for a password', async () => {
  const { unmount } = renderPage(<WithdrawalsView wd={wd(DATA)} onWithdraw={() => {}} />)
  expect(screen.getByRole('button', { name: 'Thay đổi' })).toBeDisabled()
  expect(screen.getByText(/Đang có yêu cầu rút chờ xử lý/)).toBeInTheDocument()
  unmount()
  renderPage(<WithdrawalsView wd={wd({ ...DATA, account: null, hasPassword: false, balance: { ...BALANCE, pending: 0 } })} onWithdraw={() => {}} />)
  await userEvent.click(screen.getByRole('button', { name: 'Thêm tài khoản' }))
  await userEvent.selectOptions(screen.getByLabelText('Ngân hàng'), 'ACB')
  await userEvent.type(screen.getByLabelText('Số tài khoản'), '123456')
  await userEvent.type(screen.getByLabelText(/Nhập lại số tài khoản/), '123456')
  await userEvent.type(screen.getByLabelText(/Chủ tài khoản/), 'An')
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  expect(screen.getByRole('button', { name: 'Gửi mã xác nhận' })).toBeEnabled()
  expect(screen.queryByLabelText(/Mật khẩu/)).toBeNull()
})
