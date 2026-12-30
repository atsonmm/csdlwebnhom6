import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'
import AdminOrders from './AdminOrders'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const BASE = fixture('org-orders')
const EVENTS = {
  events: [
    { eventId: 42, title: 'Đêm Nhạc Đang Bán', orgName: 'Công ty Fixture', orders: 2, paidOrders: 1, tickets: 1, checkedIn: 0, revenue: 850000, lastOrderAt: '2026-11-07T05:12:18+07:00' },
    { eventId: 43, title: 'Đêm Nhạc Sắp Mở Bán', orgName: null, orders: 1, paidOrders: 0, tickets: 0, checkedIn: 0, revenue: 0, lastOrderAt: '2026-11-05T09:00:00+07:00' },
  ],
}
const ORGS = { organizers: [{ userId: 7, code: 'ORG-00007', orgName: 'Công ty Fixture', email: 'f@x.vn', phone: '0912000999', createdAt: '2026-11-01T10:00:00+07:00' }] }

beforeEach(() => {
  api.mockReset()
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/admin/orders*': BASE, '/admin/order-events*': EVENTS, '/admin/organizers': ORGS }))
})

const lastQuery = (path) => new URLSearchParams(api.mock.calls.map(([x]) => x).filter((x) => x.startsWith(`${path}?`)).at(-1)?.split('?')[1] || '')

test('list page: one row per event with its totals, no single orders; clicking opens the event', async () => {
  const onOpen = vi.fn()
  renderPage(<AdminOrders onOpen={onOpen} />)
  const row = (await screen.findByRole('button', { name: 'Đêm Nhạc Đang Bán' })).closest('tr')
  expect(row).toHaveTextContent('Công ty Fixture')
  expect(row).toHaveTextContent('0/1')
  expect(row).toHaveTextContent('850.000 ₫')
  expect(screen.getByRole('button', { name: 'Đêm Nhạc Sắp Mở Bán' }).closest('tr')).toHaveTextContent('Sàn TicketNow')
  expect(screen.queryByText('TNP9A4A8DA')).toBeNull()
  await userEvent.click(within(row).getByRole('button'))
  expect(onOpen).toHaveBeenCalledTimes(1)
  expect(onOpen).toHaveBeenCalledWith(42)
})

test('"Ban tổ chức" select filters the event list by organizerId', async () => {
  renderPage(<AdminOrders />)
  await screen.findByRole('option', { name: 'Công ty Fixture' })
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Ban tổ chức' }), '7')
  await waitFor(() => expect(lastQuery('/admin/order-events').get('organizerId')).toBe('7'))
})

test('searching filters event names and lists matching orders under each event', async () => {
  const onOpen = vi.fn()
  renderPage(<AdminOrders onOpen={onOpen} />)
  await screen.findByRole('button', { name: 'Đêm Nhạc Đang Bán' })
  await userEvent.type(screen.getByRole('searchbox'), 'dang ban')
  const found = await screen.findByRole('region', { name: 'Đơn khớp' })
  await waitFor(() => expect(lastQuery('/admin/orders').get('q')).toBe('dang ban'))
  expect(screen.queryByRole('button', { name: 'Đêm Nhạc Sắp Mở Bán' })).toBeNull()
  await userEvent.click(await within(found).findByRole('button', { name: /TNP9A4A8DA/ }))
  expect(onOpen).toHaveBeenCalledWith(42, 'TNP9A4A8DA')
  expect(within(found).getByText('Đêm Nhạc Sắp Mở Bán')).toBeInTheDocument()
})

test('event page: only that event is asked for; name is shown once, rows show the ticket type', async () => {
  const onBack = vi.fn()
  renderPage(<AdminOrders eventId={42} onBack={onBack} />)
  const row = (await screen.findByText('TNK7QF29XM')).closest('li')
  expect(within(row).getByText('Đã hoàn')).toBeInTheDocument()
  expect(row).not.toHaveTextContent('Đêm Nhạc Đang Bán')
  expect(await screen.findByRole('heading', { name: 'Đêm Nhạc Đang Bán' })).toBeInTheDocument()
  expect(lastQuery('/admin/orders').get('eventId')).toBe('42')
  await userEvent.click(screen.getByRole('button', { name: 'Tất cả sự kiện' }))
  expect(onBack).toHaveBeenCalled()
})
