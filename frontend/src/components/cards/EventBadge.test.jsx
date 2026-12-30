import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, test } from 'vitest'
import { fixture } from '@/test/fixtures'
import { toCatalogCard, toEventCard, toHeroBanner, toTicketCard, toTrendingCard } from '@/utils/cards'
import EventBadge from './EventBadge'
import EventCard from './EventCard'
import SquareEventCard from './SquareEventCard'
import TicketCard from './TicketCard'
import TrendingCard from './TrendingCard'

const BASE = { ...fixture('home').sections.hero[0], meta: { rank: 1 } }
const api = (saleState) => ({ ...BASE, saleState })
const draw = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>)

test.each([
  ['new', 'MỚI MỞ BÁN'], ['coming', 'SẮP MỞ BÁN'], ['on-sale', 'ĐANG MỞ BÁN'], ['low', 'SẮP HẾT VÉ'],
  ['sold-out', 'HẾT VÉ'], ['closed', 'ĐÃ ĐÓNG BÁN'], ['ended', 'ĐÃ DIỄN RA'],
])('badge %s → %s', (state, label) => {
  draw(<EventBadge state={state} />)
  expect(screen.getByText(label)).toBeInTheDocument()
})

test('only the sold-out badge is red', () => {
  const { container } = draw(<><EventBadge state="sold-out" /><EventBadge state="new" /></>)
  expect(container.querySelectorAll('.bg-sold')).toHaveLength(1)
  expect(screen.getByText('HẾT VÉ').closest('span')).toHaveClass('bg-sold', 'text-white')
})

test('featured card: sold out wins over the tab label; plain on-sale keeps "MỚI MỞ BÁN" in that tab', () => {
  expect(toEventCard(api('sold-out'), 'featured-new').status).toBe('HẾT VÉ')
  expect(toEventCard(api('on-sale'), 'featured-new').status).toBe('MỚI MỞ BÁN')
  expect(toEventCard(api('on-sale'), 'featured-upcoming').status).toBe('ĐANG MỞ BÁN')
  expect(toHeroBanner(api('sold-out')).status).toBe('HẾT VÉ')
})

describe('every card shows HẾT VÉ', () => {
  test.each([
    ['EventCard', () => <EventCard event={toEventCard(api('sold-out'), 'featured-new')} />],
    ['TicketCard', () => <TicketCard event={toTicketCard(api('sold-out'))} />],
    ['SquareEventCard', () => <SquareEventCard event={toCatalogCard(api('sold-out'))} />],
    ['TrendingCard', () => <TrendingCard item={toTrendingCard(api('sold-out'))} />],
  ])('%s', (_n, make) => {
    draw(make())
    expect(screen.getByText('HẾT VÉ')).toBeInTheDocument()
  })
})

test('TicketCard: no badge while plainly on sale; no "Lấy vé" button when nothing can be bought', () => {
  const { unmount } = draw(<TicketCard event={toTicketCard(api('on-sale'))} />)
  expect(screen.queryByText('ĐANG MỞ BÁN')).toBeNull()
  expect(screen.getByRole('button', { name: 'Lấy vé' })).toBeInTheDocument()
  unmount()
  draw(<TicketCard event={toTicketCard(api('sold-out'))} />)
  expect(screen.queryByRole('button', { name: 'Lấy vé' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Xem chi tiết' })).toBeInTheDocument()
})
