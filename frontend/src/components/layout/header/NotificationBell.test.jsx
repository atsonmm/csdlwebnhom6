import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import NotificationBell from './NotificationBell'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const USER = { id: 1, name: 'Khách A', email: 'a@x.vn', role: 'customer' }
const ITEMS = [
  { id: 9, title: 'Đã bán lại 1 vé', body: 'Đêm Nhạc.', link: '/ban-lai-ve', createdAt: '2027-01-02T10:00:00+07:00', read: false },
  { id: 8, title: 'Đặt vé thành công', body: 'Đêm Nhạc · 2 vé.', link: '/ve-cua-toi/TN1', createdAt: '2027-01-01T10:00:00+07:00', read: false },
  { id: 7, title: 'Sự kiện đã mở bán', body: 'Kịch.', link: '/su-kien/kich', createdAt: '2026-12-31T10:00:00+07:00', read: true },
]
let items
const serve = (user = USER) => api.mockImplementation(fakeApi({
  '/auth/me': { user },
  '/orders': { orders: [] },
  '/notifications': () => ({ items: structuredClone(items), unread: items.filter((n) => !n.read).length }),
  '/notifications/read': (_p, { body }) => {
    items = items.map((n) => (n.id === body.id || n.id <= body.upTo ? { ...n, read: true } : n))
    return { unread: items.filter((n) => !n.read).length }
  },
}))
beforeEach(() => {
  items = structuredClone(ITEMS)
  api.mockReset()
  serve()
})

test('not signed in: no bell, no request', async () => {
  serve(null)
  renderPage(<NotificationBell />)
  await waitFor(() => expect(api).toHaveBeenCalledWith('/auth/me'))
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  expect(api).not.toHaveBeenCalledWith('/notifications')
})

test('shows the unread count; picking one marks it read and opens its page', async () => {
  renderPage(<NotificationBell />, { also: [['/ban-lai-ve', <><NotificationBell key="b" /><p key="p">Trang bán lại</p></>]] })
  await userEvent.click(await screen.findByRole('button', { name: 'Thông báo, 2 chưa đọc' }))
  const list = screen.getByRole('region', { name: 'Thông báo' })
  expect(within(list).getAllByRole('listitem')).toHaveLength(3)
  await userEvent.click(within(list).getByRole('button', { name: /Đã bán lại 1 vé/ }))
  expect(api).toHaveBeenCalledWith('/notifications/read', { method: 'POST', body: { id: 9 } })
  expect(await screen.findByText('Trang bán lại')).toBeInTheDocument()
  expect(await screen.findByRole('button', { name: 'Thông báo, 1 chưa đọc' })).toBeInTheDocument()
})

test('mark all as read', async () => {
  renderPage(<NotificationBell />)
  await userEvent.click(await screen.findByRole('button', { name: 'Thông báo, 2 chưa đọc' }))
  await userEvent.click(screen.getByRole('button', { name: 'Đánh dấu đã đọc tất cả' }))
  expect(api).toHaveBeenCalledWith('/notifications/read', { method: 'POST', body: { upTo: 9 } })
  expect(screen.getByRole('button', { name: 'Thông báo' })).toBeInTheDocument()
  expect(screen.queryByText('Chưa đọc:')).not.toBeInTheDocument()
})

test('empty list and Escape closes it', async () => {
  items = []
  renderPage(<NotificationBell />)
  await userEvent.click(await screen.findByRole('button', { name: 'Thông báo' }))
  expect(screen.getByText('Bạn chưa có thông báo nào.')).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('region')).not.toBeInTheDocument()
})
