import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'
import AdminOrders from './AdminOrders'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const BASE = fixture('org-orders')
const ORDERS = { ...BASE, orders: BASE.orders.map((o, i) => ({ ...o, orgName: i === 2 ? null : 'Công ty Fixture' })) }
const ORGS = { organizers: [{ userId: 7, code: 'ORG-00007', orgName: 'Công ty Fixture', email: 'f@x.vn', phone: '0912000999', createdAt: '2026-11-01T10:00:00+07:00' }] }

beforeEach(() => {
  api.mockReset()
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/admin/orders*': ORDERS, '/admin/organizers': ORGS }))
})

const lastAdminQuery = () => {
  const p = api.mock.calls.map(([x]) => x).filter((x) => x.startsWith('/admin/orders')).at(-1)
  return new URLSearchParams(p.split('?')[1] || '')
}

test('loads platform-wide orders from /admin/orders with organizer and status', async () => {
  renderPage(<AdminOrders />)
  const refunded = (await screen.findByText('TNK7QF29XM')).closest('li')
  expect(within(refunded).getByText('Đã hoàn')).toBeInTheDocument()
  expect(within(refunded).getByText(/Công ty Fixture/)).toBeInTheDocument()
  expect(within(screen.getByText('TNZ3HD72PL').closest('li')).getByText(/Sàn TicketNow/)).toBeInTheDocument()
  expect(api).not.toHaveBeenCalledWith(expect.stringMatching(/^\/organizer\//))
})

test('"Ban tổ chức" select filters by organizerId', async () => {
  renderPage(<AdminOrders />)
  await screen.findByText('TNP9A4A8DA')
  const select = screen.getByRole('combobox', { name: 'Ban tổ chức' })
  await screen.findByRole('option', { name: 'Công ty Fixture' })
  await userEvent.selectOptions(select, '7')
  await waitFor(() => expect(lastAdminQuery().get('organizerId')).toBe('7'))
  expect(lastAdminQuery().get('page')).toBe('1')
})
