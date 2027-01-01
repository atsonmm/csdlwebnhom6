import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { useAuth } from '@/context/AuthProvider'
import { fakeApi, renderPage } from '@/test/renderApp'
import TwoFactorBox from './TwoFactorBox'

vi.mock('@/services/api', () => ({ api: vi.fn(), upload: vi.fn() }))

const ADMIN = { id: 1, name: 'Quản Trị', email: 'qt@x.vn', role: 'admin' }
const fail = (status, message) => {
  throw Object.assign(new Error(message), { status })
}
let sent

beforeEach(() => {
  sent = []
  window.history.replaceState(null, '', '/')
})

const routes = (extra) =>
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/auth/config': { googleClientId: null }, ...extra }))

function Opener() {
  const { user, openAuth } = useAuth()
  return user ? <p>Đã vào: {user.name}</p> : <button onClick={() => openAuth('login')}>mở</button>
}

test('login asks for the code only when the server requires it', async () => {
  routes({
    '/auth/login': (_p, o) => {
      sent.push(o.body.otp)
      if (!o.body.otp) return { otpRequired: true }
      return o.body.otp === '123456' ? { user: ADMIN } : fail(401, 'Mã xác thực không đúng hoặc đã hết hạn')
    },
  })
  renderPage(<Opener />)
  await userEvent.click(screen.getByRole('button', { name: 'mở' }))
  await userEvent.type(screen.getByLabelText('Nhập email hoặc số điện thoại'), 'qt@x.vn')
  await userEvent.type(screen.getByLabelText('Nhập mật khẩu'), 'mat-khau-9')
  expect(screen.queryByLabelText('Mã xác thực 6 số')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  const otp = await screen.findByLabelText('Mã xác thực 6 số')
  await userEvent.type(otp, '000000')
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Mã xác thực không đúng')
  await userEvent.clear(otp)
  await userEvent.type(otp, '123456')
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  expect(await screen.findByText('Đã vào: Quản Trị')).toBeInTheDocument()
  expect(sent).toEqual([undefined, '000000', '123456'])
})

test('after a password reset, an account with 2FA has to sign in again', async () => {
  window.history.replaceState(null, '', '/?reset=tok')
  routes({ '/auth/reset': { user: null, otpRequired: true } })
  renderPage(<Opener />)
  await userEvent.type(await screen.findByLabelText('Mật khẩu mới', { selector: 'input' }), 'mat-khau-moi-9')
  await userEvent.type(screen.getByLabelText('Nhập lại mật khẩu mới'), 'mat-khau-moi-9')
  await userEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu mới' }))
  expect(await screen.findByLabelText('Nhập email hoặc số điện thoại')).toBeInTheDocument()
  expect(screen.queryByText(/Đã vào/)).toBeNull()
})

test('set up: password → QR → code turns it on', async () => {
  routes({
    '/admin/totp': { enabled: false },
    '/admin/totp/setup': (_p, o) => (sent.push(o.body), { secret: 'ABCDEF234567', uri: 'otpauth://totp/TicketNow:qt?secret=ABCDEF234567' }),
    '/admin/totp/enable': (_p, o) => (sent.push(o.body), { enabled: true }),
  })
  renderPage(<TwoFactorBox />)
  await userEvent.type(await screen.findByLabelText('Mật khẩu hiện tại'), 'mat-khau-9')
  await userEvent.click(screen.getByRole('button', { name: 'Cài xác thực 2 lớp' }))
  expect(await screen.findByRole('img', { name: 'Mã QR cài xác thực 2 lớp' })).toBeInTheDocument()
  expect(screen.getByText('ABCDEF234567')).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Mã 6 số trong ứng dụng'), '123456')
  await userEvent.click(screen.getByRole('button', { name: 'Bật xác thực 2 lớp' }))
  await waitFor(() => expect(screen.getByText(/Đang bật/)).toBeInTheDocument())
  expect(sent).toEqual([{ password: 'mat-khau-9' }, { code: '123456' }])
})
