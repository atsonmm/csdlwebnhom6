import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/common/Toast'
import { AuthProvider, useAuth } from '@/context/AuthProvider'

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body })
const TITLE = 'Thư chào mừng đang trên đường tới bạn'

function Open({ view }) {
  const { openAuth } = useAuth()
  return <button onClick={() => openAuth(view)}>mở</button>
}

function start(view, routes) {
  vi.stubGlobal('fetch', vi.fn(async (url) => routes[url] || reply(200, { user: null, googleClientId: null })))
  render(<ToastProvider><AuthProvider><Open view={view} /></AuthProvider></ToastProvider>)
  fireEvent.click(screen.getByText('mở'))
}

function register() {
  const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
  type(/^Họ và tên/, 'An Nguyễn')
  type(/^Email hoặc số điện thoại/, 'an@x.vn')
  type(/^Mật khẩu \(tối thiểu/, 'matkhau1')
  type(/^Nhập lại mật khẩu/, 'matkhau1')
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
}

afterEach(() => vi.unstubAllGlobals())

test('tài khoản mới được gửi thư: nhắc xem Thư rác, bấm Đã hiểu thì ẩn', async () => {
  start('register', { '/api/auth/register': reply(201, { user: { id: 1, name: 'An', email: 'an@x.vn' }, mailed: true }) })
  register()
  expect(await screen.findByText(TITLE)).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('an@x.vn')
  fireEvent.click(screen.getByRole('button', { name: 'Đã hiểu' }))
  expect(screen.queryByText(TITLE)).toBeNull()
})

test('không gửi thư (chưa cấu hình email, đăng ký bằng số điện thoại): không nhắc', async () => {
  start('register', { '/api/auth/register': reply(201, { user: { id: 1, name: 'An', email: 'an@x.vn' }, mailed: false }) })
  register()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.queryByText(TITLE)).toBeNull()
})

test('quên mật khẩu: màn hình đã gửi có dòng nhắc Thư rác', async () => {
  start('forgot', { '/api/auth/forgot': reply(200, { ok: true }) })
  fireEvent.change(screen.getByLabelText(/^Email hoặc số điện thoại/), { target: { value: 'an@x.vn' } })
  fireEvent.click(screen.getByRole('button', { name: 'Gửi liên kết khôi phục' }))
  expect(await screen.findByText(/ngó thử mục Thư rác/)).toBeInTheDocument()
})
