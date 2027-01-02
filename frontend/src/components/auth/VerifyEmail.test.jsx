import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import VerifyEmailNotice from './VerifyEmail'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const open = (over = {}) => {
  api.mockImplementation(fakeApi({ '/auth/me': { user: { id: 1, name: 'A', email: 'a@x.vn', role: 'customer', emailVerified: false, ...over } }, '/orders': { orders: [] } }))
  return renderPage(<VerifyEmailNotice />)
}
beforeEach(() => {
  api.mockReset()
  localStorage.clear()
})

test('reminds until closed, and stays closed for that address', async () => {
  const first = open()
  await screen.findByText(/Email a@x.vn chưa được xác minh/)
  await userEvent.click(screen.getByRole('button', { name: 'Tắt lời nhắc' }))
  expect(screen.queryByRole('note')).toBeNull()
  first.unmount()

  open({ email: 'moi@x.vn' })
  expect(await screen.findByText(/Email moi@x.vn chưa được xác minh/)).toBeInTheDocument()
})

test.each([[{ emailVerified: true }], [{ email: null }]])('no reminder for %j', async (over) => {
  open(over)
  await waitFor(() => expect(api).toHaveBeenCalledWith('/auth/me'))
  await new Promise((r) => setTimeout(r, 20))
  expect(screen.queryByRole('note')).toBeNull()
})
