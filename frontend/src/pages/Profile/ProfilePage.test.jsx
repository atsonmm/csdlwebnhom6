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

test('đổi mật khẩu: sai thì báo ngay dưới ô, không gửi lên máy chủ', async () => {
  await open()
  const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
  type('Mật khẩu hiện tại', 'cu-12345')
  type('Mật khẩu mới', 'ngan')
  type('Nhập lại mật khẩu mới', 'ngan')
  const submit = screen.getByRole('button', { name: 'Đổi mật khẩu' })
  fireEvent.click(submit)
  expect(screen.getByLabelText('Mật khẩu mới')).toHaveAccessibleDescription('Mật khẩu mới chưa đủ các yêu cầu bên dưới')
  type('Mật khẩu mới', '080223120605') // chỉ có số
  fireEvent.click(submit)
  expect(screen.getByLabelText('Mật khẩu mới')).toHaveAccessibleDescription('Mật khẩu mới chưa đủ các yêu cầu bên dưới')
  type('Mật khẩu mới', 'Moi-123456')
  fireEvent.click(submit)
  expect(screen.getByLabelText('Nhập lại mật khẩu mới')).toHaveAccessibleDescription('Mật khẩu nhập lại không khớp')
  expect(api).not.toHaveBeenCalledWith('/auth/password', expect.anything())
})

test('đổi mật khẩu: đủ yêu cầu thì gửi, máy chủ từ chối thì báo dưới đúng ô', async () => {
  await open()
  const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
  type('Mật khẩu hiện tại', 'sai-mat-khau')
  type('Mật khẩu mới', 'Ve-thu-2027')
  type('Nhập lại mật khẩu mới', 'Ve-thu-2027')
  api.mockRejectedValueOnce(Object.assign(new Error('Mật khẩu hiện tại không đúng'), { status: 400 }))
  fireEvent.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }))
  await waitFor(() => expect(screen.getByLabelText('Mật khẩu hiện tại')).toHaveAccessibleDescription('Mật khẩu hiện tại không đúng'))
  expect(api).toHaveBeenCalledWith('/auth/password', { method: 'POST', body: { current: 'sai-mat-khau', password: 'Ve-thu-2027' } })
})

test('đổi email thì hỏi mật khẩu hiện tại, không đổi thì không hỏi', async () => {
  await open()
  expect(screen.queryByLabelText('Mật khẩu hiện tại để đổi email')).toBeNull()
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'moi@x.vn' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu hiện tại để đổi email'), { target: { value: 'matkhau1' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  await waitFor(() => expect(updateUser).toHaveBeenCalled())
  expect(api.mock.lastCall[1].body).toMatchObject({ email: 'moi@x.vn', currentPassword: 'matkhau1' })
})
