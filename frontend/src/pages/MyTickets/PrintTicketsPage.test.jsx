import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { customerOrder } from '@/test/customerOrder'
import { fakeApi, renderPage } from '@/test/renderApp'
import { downloadTicketImage } from '@/utils/ticketImage'
import MyTicketsPage from './MyTicketsPage'
import PrintTicketsPage from './PrintTicketsPage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))
vi.mock('@/utils/ticketImage', async (original) => ({ ...(await original()), downloadTicketImage: vi.fn() }))

const k = customerOrder().tickets[0]
let orders

beforeEach(() => {
  orders = [customerOrder({ tickets: [k, { ...k, code: 'BBBB-2222' }, { ...k, code: 'CCCC-3333', resale: { status: 'listed', listingId: 'RSL1', price: 1 } }] })]
  downloadTicketImage.mockReset()
  api.mockReset()
  api.mockImplementation(fakeApi({ '/auth/me': { user: { id: 1, name: 'A', email: 'a@x.vn', role: 'customer' } }, '/orders': () => ({ orders: structuredClone(orders) }) }))
})
afterEach(() => {
  vi.unstubAllGlobals()
})
const open = () => renderPage(<PrintTicketsPage />, { path: '/ve-cua-toi/:orderId/in-ve', route: '/ve-cua-toi/TNP9A4A8DA/in-ve' })

test('prints only the valid tickets, each with its own QR', async () => {
  const print = vi.fn()
  vi.stubGlobal('print', print)
  const { container } = open()
  await userEvent.click(await screen.findByRole('button', { name: 'In vé / Lưu PDF' }))
  expect(print).toHaveBeenCalledOnce()
  const area = container.querySelector('[data-print-area]')
  expect([...area.querySelectorAll('[data-qr-value]')].map((x) => x.dataset.qrValue)).toEqual([k.code, 'BBBB-2222'])
  expect(within(area).queryByText('CCCC-3333')).toBeNull()
})

test('refunded order has nothing to print', async () => {
  orders = [customerOrder({ status: 'refunded' })]
  open()
  expect(await screen.findByText('Đơn này không có vé nào in được.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'In vé / Lưu PDF' })).toBeNull()
})

test('My tickets: one image button per valid ticket, one print link per order', async () => {
  renderPage(<MyTicketsPage />)
  const buttons = await screen.findAllByRole('button', { name: 'Tải ảnh vé' })
  expect(buttons).toHaveLength(2)
  expect(screen.getByRole('link', { name: 'In vé / Lưu PDF' })).toHaveAttribute('href', '/ve-cua-toi/TNP9A4A8DA/in-ve')
  await userEvent.click(buttons[1])
  expect(downloadTicketImage.mock.calls[0][1].code).toBe('BBBB-2222')
})

test('image cannot be made → the user is told', async () => {
  downloadTicketImage.mockRejectedValue(new Error('hỏng'))
  renderPage(<MyTicketsPage />)
  await userEvent.click((await screen.findAllByRole('button', { name: 'Tải ảnh vé' }))[0])
  expect(await screen.findByText('Chưa tải được ảnh vé, vui lòng thử lại')).toBeInTheDocument()
})
