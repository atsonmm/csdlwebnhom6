import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import EventHead from './EventHead'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

beforeEach(() => {
  api.mockReset()
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/admin/events/42*': { event: { title: 'Đêm Nhạc' }, organizer: null } }))
})
const asked = () => api.mock.calls.some(([p]) => p.startsWith('/admin/events/'))

test('uses the name from the list; back and link buttons work', async () => {
  const onBack = vi.fn()
  const onClick = vi.fn()
  renderPage(<EventHead eventId={42} known={{ title: 'Từ danh sách', orgName: 'Công ty A' }} onBack={onBack} link={{ label: 'Xem đơn', onClick }} />)
  expect(screen.getByRole('heading', { name: 'Từ danh sách' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Tất cả sự kiện' }))
  await userEvent.click(screen.getByRole('button', { name: 'Xem đơn' }))
  expect(onBack).toHaveBeenCalledOnce()
  expect(onClick).toHaveBeenCalledOnce()
  expect(asked()).toBe(false)
})

test('asks the server for the name when the list has none; unknown event still has a heading', async () => {
  const { unmount } = renderPage(<EventHead eventId={42} onBack={() => {}} />)
  expect(await screen.findByRole('heading', { name: 'Đêm Nhạc' })).toBeInTheDocument()
  expect(screen.getByText('Sàn TicketNow')).toBeInTheDocument()
  unmount()
  renderPage(<EventHead eventId={99} onBack={() => {}} />)
  expect(await screen.findByRole('heading', { name: 'Sự kiện #99' })).toBeInTheDocument()
})
