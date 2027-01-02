import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { customerOrder } from '@/test/customerOrder'
import ETicket from './ETicket'

vi.mock('@/context/AuthProvider', () => ({ useAuth: () => ({ user: null }) }))
vi.mock('@/services/api', () => ({ api: vi.fn(async () => { throw new Error('no api') }) }))

let release
beforeEach(() => {
  release = vi.fn().mockResolvedValue()
  navigator.wakeLock = { request: vi.fn().mockResolvedValue({ release, addEventListener: vi.fn() }) }
})
afterEach(() => {
  delete navigator.wakeLock
  document.body.style.overflow = ''
})

const show = (order = customerOrder()) => render(<MemoryRouter><ETicket order={order} /></MemoryRouter>)

test('"Hiện mã" opens a full-screen white dialog with a big QR, the code, tier and event; keeps the screen awake', async () => {
  show()
  await userEvent.click(screen.getByRole('button', { name: /Hiện mã/ }))
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveAttribute('aria-modal', 'true')
  const qr = within(dialog).getByRole('img', { name: /Mã QR/ })
  expect(Number(qr.getAttribute('width'))).toBeGreaterThanOrEqual(280)
  expect(dialog).toHaveTextContent('K7QF-29XM')
  expect(dialog).toHaveTextContent('VIP')
  expect(dialog).toHaveTextContent('Đêm Nhạc Đang Bán')
  expect(navigator.wakeLock.request).toHaveBeenCalledWith('screen')
  expect(document.body.style.overflow).toBe('hidden')
})

test('Esc and the Đóng button close it and give focus back to the "Hiện mã" button', async () => {
  show()
  const trigger = screen.getByRole('button', { name: /Hiện mã/ })
  await userEvent.click(trigger)
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(trigger).toHaveFocus()
  await userEvent.click(trigger)
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Đóng' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.body.style.overflow).toBe('')
})

test('tickets that are listed for resale or already sold have no "Hiện mã" button', () => {
  const t = customerOrder().tickets[0]
  show(customerOrder({ tickets: [{ ...t, resale: { status: 'listed', listingId: 'RSL123456789', price: 800000 } }] }))
  expect(screen.queryByRole('button', { name: /Hiện mã/ })).toBeNull()
})

test('refunded / cancelled orders have no "Hiện mã" button', () => {
  show(customerOrder({ status: 'refunded', refundAmount: 900000 }))
  expect(screen.queryByRole('button', { name: /Hiện mã/ })).toBeNull()
})

test('with several tickets each card has its own button and the sheet shows that ticket', async () => {
  const t = customerOrder().tickets[0]
  show(customerOrder({ tickets: [{ ...t, code: 'AAAA-1111', seat: 'A1' }, { ...t, code: 'BBBB-2222', seat: 'A2' }] }))
  const buttons = screen.getAllByRole('button', { name: /Hiện mã/ })
  expect(buttons).toHaveLength(2)
  await userEvent.click(buttons[1])
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveTextContent('BBBB-2222')
  expect(dialog).toHaveTextContent('A2')
  expect(dialog).not.toHaveTextContent('AAAA-1111')
})