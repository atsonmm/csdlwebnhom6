import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/common/Toast'
import { api, upload } from '@/services/api'
import ProfilePage from './ProfilePage'

const user = { id: 1, name: 'An Nguyễn', email: 'an@x.vn', phone: null, role: 'customer', avatarUrl: null }
const updateUser = vi.fn()
vi.mock('@/context/AuthProvider', () => ({ useAuth: () => ({ user, ready: true, updateUser }) }))
vi.mock('@/services/api', () => ({ api: vi.fn(), upload: vi.fn() }))
vi.mock('@/utils/avatarImage', () => ({ toAvatarFile: vi.fn(async (f) => f) }))
beforeEach(() => vi.clearAllMocks())

async function open(over = {}) {
  const profile = { ...user, createdAt: '2026-12-29T10:00:00+07:00', hasPassword: true, emailLocked: false, birthDate: null, gender: null, ...over }
  const page = (u) => ({ user: u, stats: { orders: 0, tickets: 0, spent: 0 }, organizer: null, recentOrders: [] })
  api.mockImplementation(async (_path, opts) => page(opts?.body ? { ...profile, ...opts.body } : profile))
  render(<MemoryRouter initialEntries={['/tai-khoan']}><ToastProvider><ProfilePage /></ToastProvider></MemoryRouter>)
  await screen.findByText('Hoạt động')
}

test('tài khoản có mật khẩu: hiện phần đổi mật khẩu, sửa được email', async () => {
  await open()
  expect(screen.getByRole('heading', { name: 'Đổi mật khẩu' })).toBeInTheDocument()
  expect(screen.getByLabelText('Email')).toBeEnabled()
})

test('tài khoản Google: ẩn phần đổi mật khẩu, khoá email', async () => {
  await open({ hasPassword: false, emailLocked: true })
  expect(screen.queryByText('Đổi mật khẩu')).toBeNull()
  expect(screen.getByLabelText('Email')).toBeDisabled()
})

test('lưu ngày sinh và giới tính', async () => {
  await open()
  fireEvent.change(screen.getByLabelText('Ngày sinh'), { target: { value: '2005-05-06' } })
  fireEvent.click(screen.getByLabelText('Nam'))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  await waitFor(() => expect(updateUser).toHaveBeenCalled())
  expect(api).toHaveBeenLastCalledWith('/auth/profile', { method: 'PATCH', body: { name: 'An Nguyễn', email: 'an@x.vn', phone: '', birthDate: '2005-05-06', gender: 'male' } })
})

test('đổi ảnh đại diện: tải lên rồi cập nhật ảnh trên toàn trang', async () => {
  await open()
  upload.mockResolvedValue({ avatarUrl: '/api/uploads/a.jpg' })
  fireEvent.change(screen.getByTestId('avatar-input'), { target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] } })
  await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ ...user, avatarUrl: '/api/uploads/a.jpg' }))
  expect(upload).toHaveBeenCalledWith('/auth/avatar', expect.any(File))
})

test('menu tài khoản: đánh dấu trang đang mở', async () => {
  await open()
  expect(screen.getByRole('link', { name: 'Cài đặt tài khoản' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: 'Đơn hàng của tôi' })).toHaveAttribute('href', '/ve-cua-toi')
})
