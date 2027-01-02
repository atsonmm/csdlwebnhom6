import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import AuthButton from './AuthButton'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

test('the account menu lists only pages that exist', async () => {
  api.mockImplementation(fakeApi({ '/auth/me': { user: { id: 1, name: 'Khách', email: 'a@x.vn', role: 'customer' } }, '/orders': { orders: [] } }))
  renderPage(<AuthButton />, { also: [['/tai-khoan', <p key="p">trang cá nhân đã mở</p>]] })
  await userEvent.click(await screen.findByRole('button', { name: /Khách/ }))
  expect(screen.getAllByRole('menuitem').map((m) => m.textContent.trim())).toEqual(['Vé của tôi', 'Bán lại vé', 'Đã lưu', 'Trang cá nhân', 'Đăng xuất'])
  await userEvent.click(screen.getByRole('menuitem', { name: 'Trang cá nhân' }))
  expect(screen.getByText('trang cá nhân đã mở')).toBeInTheDocument()
})
