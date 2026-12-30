import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import TicketLookup from './TicketLookup'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const found = (over = {}, order = {}) => ({
  ticket: { code: 'K7QF-29XM', orderId: 'TNP9A4A8DA', eventId: 42, eventTitle: 'Đêm Nhạc Đang Bán', showId: '20261230-1930',
            startsAt: '2026-12-30T19:30:00+07:00', tierName: 'VIP', seat: null, buyerName: 'Lê Thu Hà', checkedInAt: null, ...over },
  order: { id: 'TNP9A4A8DA', status: 'paid', total: 850000, createdAt: '2026-11-07T05:12:18+07:00', buyerName: 'Lê Thu Hà', buyerEmail: 'ha@x.vn', ...order },
  event: { id: 42, title: 'Đêm Nhạc Đang Bán', slug: 'dem-nhac-dang-ban', status: 'approved', orgName: 'Công ty Fixture' },
})
let reply

beforeEach(() => {
  reply = () => found()
  api.mockReset()
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/admin/tickets/*': (p) => reply(p) }))
})

async function lookup(code) {
  await userEvent.clear(screen.getByRole('textbox', { name: 'Tra mã vé' }))
  await userEvent.type(screen.getByRole('textbox', { name: 'Tra mã vé' }), `${code}{Enter}`)
}

test('shows the ticket, its order and "Chưa soát"; never posts a check-in', async () => {
  const onShowOrder = vi.fn()
  renderPage(<TicketLookup onShowOrder={onShowOrder} />)
  await lookup('k7qf-29xm')
  expect(api).toHaveBeenCalledWith('/admin/tickets/K7QF-29XM')
  const card = await screen.findByRole('region', { name: 'Kết quả tra mã vé' })
  expect(card).toHaveTextContent('Chưa soát')
  expect(card).toHaveTextContent('VIP')
  expect(card).toHaveTextContent('Công ty Fixture')
  expect(card).toHaveTextContent('Đã trả')
  await userEvent.click(screen.getByRole('button', { name: 'Xem đơn trong sổ' }))
  expect(onShowOrder).toHaveBeenCalledWith('TNP9A4A8DA', 42)
  expect(api.mock.calls.some(([, o]) => o?.method === 'POST')).toBe(false)
})

test('checked-in ticket shows the time; refunded order says so', async () => {
  reply = () => found({ checkedInAt: '2026-11-08T19:05:00+07:00' })
  renderPage(<TicketLookup />)
  await lookup('K7QF-29XM')
  expect(await screen.findByText('Đã soát lúc 19:05 08/11')).toBeInTheDocument()
  reply = () => found({}, { status: 'refunded' })
  await lookup('K7QF-29XA')
  expect(await screen.findByText('Đơn đã hoàn')).toBeInTheDocument()
})

test('not found → API message', async () => {
  reply = () => {
    const e = new Error('Không tìm thấy vé')
    e.status = 404
    throw e
  }
  renderPage(<TicketLookup />)
  await lookup('ZZZZ-ZZZZ')
  expect(await screen.findByText('Không tìm thấy vé')).toBeInTheDocument()
})
