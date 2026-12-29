import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/common/Toast'
import AuthModal from './AuthModal'

let googleCallback
let replies

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body })

beforeEach(() => {
  googleCallback = null
  replies = []
  window.google = {
    accounts: { id: { initialize: vi.fn((o) => { googleCallback = o.callback }), renderButton: vi.fn() } },
  }
  // jsdom không tải script ngoài: coi như thư viện Google đã nạp xong
  vi.spyOn(document.head, 'append').mockImplementation((el) => setTimeout(() => el.onload(), 0))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  delete window.google
})

function open(clientId, onSuccess = vi.fn()) {
  const fetch = vi.fn(async (url) => (url === '/api/auth/config' ? reply(200, { googleClientId: clientId }) : replies.shift()))
  vi.stubGlobal('fetch', fetch)
  render(<ToastProvider><AuthModal view="login" onViewChange={vi.fn()} onClose={vi.fn()} onSuccess={onSuccess} /></ToastProvider>)
  return { fetch, onSuccess }
}

test('chưa cấu hình Google: không hiện nút, form mật khẩu vẫn dùng được', async () => {
  const { fetch } = open(null)
  await waitFor(() => expect(fetch).toHaveBeenCalled())
  expect(window.google.accounts.id.renderButton).not.toHaveBeenCalled()
  expect(screen.queryByText('Hoặc')).toBeNull()
  expect(screen.getByLabelText(/Nhập mật khẩu/)).toBeInTheDocument()
})

test('chọn tài khoản Google → đăng nhập', async () => {
  const { fetch, onSuccess } = open('id-thu')
  await screen.findByText('Hoặc')
  replies.push(reply(200, { user: { id: 1, name: 'An' }, mailed: true }))
  googleCallback({ credential: 'token-google' })
  await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({ id: 1, name: 'An' }, true))
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toEqual({ credential: 'token-google', password: '' })
})

test('email đã có tài khoản: hỏi mật khẩu rồi liên kết', async () => {
  const { fetch, onSuccess } = open('id-thu')
  await screen.findByText('Hoặc')
  replies.push(reply(409, { error: 'cần liên kết' }), reply(401, { error: 'Mật khẩu không đúng' }), reply(200, { user: { id: 1, name: 'An' } }))
  googleCallback({ credential: 'token-google' })
  const button = await screen.findByRole('button', { name: 'Liên kết và đăng nhập' })
  fireEvent.change(screen.getByLabelText(/Nhập mật khẩu/), { target: { value: 'matkhau1' } })
  fireEvent.click(button)
  expect(await screen.findByRole('alert')).toHaveTextContent('Mật khẩu không đúng')
  expect(onSuccess).not.toHaveBeenCalled()
  fireEvent.click(button)
  await waitFor(() => expect(onSuccess).toHaveBeenCalled())
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toEqual({ credential: 'token-google', password: 'matkhau1' })
})
