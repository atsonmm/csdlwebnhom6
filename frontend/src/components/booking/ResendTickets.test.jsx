import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { customerOrder } from '@/test/customerOrder'
import { fakeApi, renderPage } from '@/test/renderApp'
import ResendTickets from './ResendTickets'

vi.mock('@/services/api', () => ({ api: vi.fn() }))
const OPEN = { name: 'Gửi lại vé qua email' }
let reply

const show = (order, email = 'toi@x.vn') => {
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: { id: 1, name: 'A', email, role: 'customer' } },
    '/orders/TNP9A4A8DA/email': (o) => reply(o),
  }))
  return renderPage(<><ResendTickets order={order} /><p>xong</p></>)
}
beforeEach(() => {
  reply = () => ({ email: 'toi@x.vn' })
})

test('lets a buyer who mistyped the order email pick the account email', async () => {
  show(customerOrder())
  await userEvent.click(await screen.findByRole('button', OPEN))
  expect(screen.getByRole('radio', { name: /ha@x\.vn/ })).toBeChecked()
  await userEvent.click(await screen.findByRole('radio', { name: /toi@x\.vn/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Gửi vé' }))
  expect(await screen.findByText(/Đã gửi vé tới toi@x\.vn/)).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith('/orders/TNP9A4A8DA/email', { method: 'POST', body: { to: 'account' } })
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('same email shows once; a failed send keeps the dialog open', async () => {
  reply = () => { throw new Error('Chưa gửi được email') }
  show(customerOrder(), 'HA@x.vn')
  await userEvent.click(await screen.findByRole('button', OPEN))
  expect(screen.getAllByRole('radio')).toHaveLength(1)
  await userEvent.click(screen.getByRole('button', { name: 'Gửi vé' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Chưa gửi được email')
})

test('no button when no ticket can be used any more; online tickets still can', async () => {
  const [k] = customerOrder().tickets
  const { unmount } = show(customerOrder({ tickets: [{ ...k, checkedInAt: '2026-11-07T05:12:18+07:00' }] }))
  await screen.findByText('xong')
  expect(screen.queryByRole('button', OPEN)).toBeNull()
  unmount()
  show(customerOrder({ isOnline: true }))
  expect(await screen.findByRole('button', OPEN)).toBeInTheDocument()
})
