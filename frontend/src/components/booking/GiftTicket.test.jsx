import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { customerOrder } from '@/test/customerOrder'
import { fakeApi, renderPage } from '@/test/renderApp'
import MyTicketsPage from '@/pages/MyTickets/MyTicketsPage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))
const PATH = '/orders/TNP9A4A8DA/tickets/K7QF-29XM/gift'
const OPEN = { name: 'Tặng vé' }
const k = customerOrder().tickets[0]
let orders
let give

beforeEach(() => {
  orders = [customerOrder()]
  give = () => {
    orders = [customerOrder({ tickets: [{ ...k, transferredAt: '2026-11-10T10:00:00+07:00', giftedTo: 'ban@x.vn' }] })]
    return { email: 'ban@x.vn' }
  }
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: { id: 1, name: 'A', email: 'a@x.vn', role: 'customer' } },
    '/orders': () => ({ orders: structuredClone(orders) }), '/orders/holds': { holds: [] }, [PATH]: () => give(),
  }))
})

test('gives a ticket only after the email is confirmed, then hides its code', async () => {
  renderPage(<MyTicketsPage />)
  await userEvent.click(await screen.findByRole('button', OPEN))
  const submit = screen.getByRole('button', { name: 'Tặng vé này' })
  const email = screen.getByLabelText('Email tài khoản TicketNow của người nhận')
  await userEvent.type(email, 'ban@x.v')
  expect(screen.queryByRole('checkbox', { name: /kiểm tra đúng email/ })).toBeNull()
  await userEvent.type(email, 'n')
  expect(submit).toBeDisabled()
  await userEvent.click(screen.getByRole('checkbox', { name: /ban@x\.vn/ }))
  await userEvent.type(email, 'x{Backspace}') // sửa địa chỉ → phải xác nhận lại
  expect(submit).toBeDisabled()
  await userEvent.click(screen.getByRole('checkbox', { name: /ban@x\.vn/ }))
  await userEvent.click(submit)
  expect(api).toHaveBeenCalledWith(PATH, { method: 'POST', body: { email: 'ban@x.vn' } })
  expect((await screen.findAllByText('Đã tặng')).length).toBeGreaterThan(0)
  expect(screen.queryByText(k.code)).toBeNull()
  expect(screen.queryByRole('button', OPEN)).toBeNull()
})

test('server refusal stays in the dialog', async () => {
  give = () => { throw new Error('Email này chưa có tài khoản TicketNow') }
  renderPage(<MyTicketsPage />)
  await userEvent.click(await screen.findByRole('button', OPEN))
  await userEvent.type(screen.getByLabelText('Email tài khoản TicketNow của người nhận'), 'la@x.vn')
  await userEvent.click(screen.getByRole('checkbox', { name: /la@x\.vn/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Tặng vé này' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('chưa có tài khoản')
})

test('a received ticket says who gave it and shows no price', async () => {
  orders = [customerOrder({ kind: 'gift', giftFrom: 'nguoi-tang@x.vn', total: 0, subtotal: 0, tickets: [{ ...k, price: 0 }] })]
  renderPage(<MyTicketsPage />)
  expect(await screen.findByText('Vé được tặng bởi nguoi-tang@x.vn')).toBeInTheDocument()
  expect(screen.queryByText('Giá vé')).toBeNull()
  expect(screen.getByRole('button', OPEN)).toBeInTheDocument()
})

test('used or listed tickets cannot be given', async () => {
  orders = [customerOrder({ tickets: [{ ...k, checkedInAt: '2026-11-07T05:12:18+07:00' }, { ...k, code: 'BBBB-2222', resale: { status: 'listed', listingId: 'RSL1', price: 1 } }] })]
  renderPage(<MyTicketsPage />)
  await screen.findByText(k.code)
  expect(screen.queryByRole('button', OPEN)).toBeNull()
})
