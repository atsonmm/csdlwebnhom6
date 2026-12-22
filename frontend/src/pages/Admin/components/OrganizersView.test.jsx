import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'
import OrganizersView from './OrganizersView'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

export const ORGS = {
  organizers: [
    { userId: 7, code: 'ORG-00007', orgName: 'Công ty Fixture', email: 'f@x.vn', phone: '0912000999', createdAt: '2026-11-01T10:00:00+07:00',
      events: 4, live: 2, pending: 1, revenue: 2350000, fee: 117500 },
    { userId: 9, code: 'ORG-00009', orgName: 'CLB Chạy Đêm', email: 'run@x.vn', phone: '0912000888', createdAt: '2026-10-20T10:00:00+07:00',
      events: 0, live: 0, pending: 0, revenue: 0, fee: 0 },
  ],
}

beforeEach(() => {
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/admin/organizers': ORGS,
    '/admin/organizers/7/events': { events: fixture('org-me').events },
    '/admin/organizers/9/events': { events: [] },
  }))
})

test('lists organizers with their numbers', async () => {
  renderPage(<OrganizersView />)
  const row = (await screen.findByText('Công ty Fixture')).closest('li')
  expect(row).toHaveTextContent('ORG-00007')
  expect(row).toHaveTextContent('2.350.000 ₫')
  expect(row).toHaveTextContent('117.500 ₫')
  expect(row).toHaveTextContent('4 sự kiện · 2 đang bán · 1 chờ duyệt')
})

test('clicking an organizer shows its events with phase stamps; back returns', async () => {
  renderPage(<OrganizersView />)
  await userEvent.click(await screen.findByRole('button', { name: /Công ty Fixture/ }))
  const list = await screen.findByRole('list', { name: 'Sự kiện của Công ty Fixture' })
  const onSale = fixture('org-me').events.find((e) => e.phase === 'on-sale')
  expect(within(list).getByText(onSale.title).closest('li')).toHaveTextContent('Đang bán')
  expect(api).toHaveBeenCalledWith('/admin/organizers/7/events')
  await userEvent.click(screen.getByRole('button', { name: 'Tất cả ban tổ chức' }))
  expect(await screen.findByText('CLB Chạy Đêm')).toBeInTheDocument()
})

test('organizer without events → empty message', async () => {
  renderPage(<OrganizersView />)
  await userEvent.click(await screen.findByRole('button', { name: /CLB Chạy Đêm/ }))
  expect(await screen.findByText('Ban tổ chức này chưa có sự kiện nào.')).toBeInTheDocument()
})

test('Gỡ sự kiện: only for cancellable phases, requires reason + typed title, posts to admin cancel', async () => {
  const onSale = fixture('org-me').events.find((e) => e.phase === 'on-sale')
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/admin/organizers': ORGS,
    '/admin/organizers/7/events': { events: fixture('org-me').events },
    [`/admin/events/${onSale.id}/cancel`]: { deleted: false, refundedOrders: 2, refundedAmount: 600000, event: { ...onSale, phase: 'cancelled' } },
  }))
  renderPage(<OrganizersView />)
  await userEvent.click(await screen.findByRole('button', { name: /Công ty Fixture/ }))
  const row = (await screen.findByText(onSale.title)).closest('li')
  await userEvent.click(within(row).getByRole('button', { name: 'Gỡ sự kiện' }))
  const dialog = screen.getByRole('dialog')
  const submit = within(dialog).getByRole('button', { name: 'Gỡ sự kiện' })
  await userEvent.type(within(dialog).getByPlaceholderText(/5–300 ký tự/), 'Vi phạm điều khoản')
  expect(submit).toBeDisabled()
  await userEvent.type(within(dialog).getByRole('textbox', { name: 'Gõ lại tên sự kiện để xác nhận' }), onSale.title)
  await userEvent.click(submit)
  expect(api).toHaveBeenCalledWith(`/admin/events/${onSale.id}/cancel`, { method: 'POST', body: { reason: 'Vi phạm điều khoản' } })
  expect(await screen.findByText('Đã gỡ sự kiện và hoàn tiền 2 đơn')).toBeInTheDocument()
})
