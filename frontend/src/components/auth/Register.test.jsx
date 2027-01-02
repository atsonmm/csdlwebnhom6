import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/common/Toast'
import { AuthProvider, useAuth } from '@/context/AuthProvider'
import { validateNewEmail } from './fields'

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body })
const SENT = reply(202, { codeSent: { email: 'an@x.vn', expiresIn: 600, resendIn: 30 } })
let calls

function Open() {
  const { openAuth, user } = useAuth()
  return <button onClick={() => openAuth('register')}>mở {user?.name}</button>
}

function start(...answers) {
  calls = []
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    if (url !== '/api/auth/register') return reply(200, { user: null, googleClientId: null })
    calls.push(JSON.parse(init.body))
    return answers.shift()
  }))
  render(<ToastProvider><AuthProvider><Open /></AuthProvider></ToastProvider>)
  fireEvent.click(screen.getByText('mở'))
}

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
function fill(email = 'An@x.vn') {
  type(/^Họ và tên/, 'An Nguyễn')
  type(/^Email/, email)
  type('Mật khẩu', 'Matkhau-1')
  type(/^Nhập lại mật khẩu/, 'Matkhau-1')
  if (!screen.getByRole('checkbox').checked) fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
}

afterEach(() => vi.unstubAllGlobals())

test('phải nhập đúng mã gửi tới email mới tạo được tài khoản', async () => {
  start(SENT, reply(400, { error: 'Mã xác nhận không đúng, còn 4 lần thử' }), reply(201, { user: { id: 1, name: 'An', email: 'an@x.vn' }, mailed: false }))
  fill()
  const code = await screen.findByLabelText(/^Mã xác nhận/)
  expect(calls[0]).toEqual({ name: 'An Nguyễn', identifier: 'an@x.vn', password: 'Matkhau-1' })
  const confirm = screen.getByRole('button', { name: 'Xác nhận và tạo tài khoản' })
  expect(confirm).toBeDisabled()
  fireEvent.change(code, { target: { value: '11a1111' } })
  fireEvent.click(confirm)
  expect(await screen.findByRole('alert')).toHaveTextContent('còn 4 lần thử')
  fireEvent.change(code, { target: { value: '222222' } })
  fireEvent.click(confirm)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(calls[2].code).toBe('222222')
})

test('email linh tinh hoặc số điện thoại: báo ngay ở ô nhập, không gọi máy chủ', () => {
  start()
  for (const bad of ['abc', 'a@b..com', '!!!@###.$$', '0912345678']) {
    fill(bad)
    expect(screen.getByText('Email không hợp lệ')).toBeInTheDocument()
  }
  expect(calls).toEqual([])
})

test('email đã đăng ký: ở lại form và hiện lý do', async () => {
  start(reply(409, { error: 'Email này đã được đăng ký' }))
  fill()
  expect(await screen.findByRole('alert')).toHaveTextContent('Email này đã được đăng ký')
  expect(screen.getByLabelText(/^Email/)).toHaveValue('An@x.vn')
})

test('quy tắc email khớp máy chủ', () => {
  for (const good of ['a@x.vn', 'nguyen.van-a_1+ve@x.vn', '21000001@hus.edu.vn', ' a@mail-1.x.com.vn ']) expect(validateNewEmail(good)).toBe('')
  for (const bad of ['', 'a..b@x.vn', '.a@x.vn', 'a@-x.vn', 'a@x.123', 'ă@x.vn', '😀@x.vn', 'a@x.v']) expect(validateNewEmail(bad)).not.toBe('')
})

test('mật khẩu thiếu chữ hoa, số hoặc ký tự đặc biệt thì báo ngay, không gửi đi', async () => {
  start(SENT)
  fill()
  await screen.findByLabelText(/^Mã xác nhận/)
  fireEvent.click(screen.getByRole('button', { name: 'Sửa thông tin đăng ký' }))
  type('Mật khẩu', 'matkhau1')
  type(/^Nhập lại mật khẩu/, 'matkhau1')
  fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
  expect(screen.getByLabelText('Mật khẩu')).toHaveAccessibleDescription('Mật khẩu chưa đủ các yêu cầu bên dưới')
  expect(screen.getByRole('list', { name: 'Yêu cầu mật khẩu' })).toHaveTextContent('đã đạt')
  expect(calls).toHaveLength(1)
})
