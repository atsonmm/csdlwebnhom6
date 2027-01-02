import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test } from 'vitest'
import { customerOrder } from '@/test/customerOrder'
import ResellLink from './ResellLink'

const show = (over) => {
  const order = customerOrder(over)
  const { unmount } = render(<MemoryRouter><ResellLink order={order} ticket={order.tickets[0]} /></MemoryRouter>)
  const link = screen.queryByRole('link', { name: 'Bán lại vé này' })
  const href = link?.getAttribute('href')
  unmount()
  return href
}
const k = customerOrder().tickets[0]
const inHours = (h) => new Date(Date.now() + h * 3600000).toISOString()

test('only tickets the server would accept can be resold, and the code stays out of the address', () => {
  expect(show()).toBe('/ban-lai-ve')
  expect(show({ start: inHours(3) })).toBe('/ban-lai-ve')
  expect(show({ start: inHours(1) })).toBeUndefined()
  expect(show({ kind: 'gift' })).toBeUndefined()
  expect(show({ status: 'refunded' })).toBeUndefined()
  expect(show({ tickets: [{ ...k, checkedInAt: inHours(-1) }] })).toBeUndefined()
  expect(show({ tickets: [{ ...k, transferredAt: inHours(-1) }] })).toBeUndefined()
  expect(show({ tickets: [{ ...k, resale: { status: 'listed', listingId: 'RSL1', price: 1 } }] })).toBeUndefined()
})
