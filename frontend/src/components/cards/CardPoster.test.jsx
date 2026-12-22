import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, test } from 'vitest'
import { fixture } from '@/test/fixtures'
import { toCatalogCard, toEventCard, toTicketCard, toTrendingCard } from '@/utils/cards'
import EventCard from './EventCard'
import SquareEventCard from './SquareEventCard'
import TicketCard from './TicketCard'
import TrendingCard from './TrendingCard'

const POSTER = '/api/uploads/' + 'a'.repeat(32) + '.jpg'
const API = { ...fixture('home').sections.hero[0], posterUrl: POSTER, meta: { rank: 1, num: 'text-tomato', tag: 'HOT', tilt: '-rotate-2', line: 'tomato' } }
const NO_POSTER = { ...API, posterUrl: null }

const CARDS = [
  ['TicketCard', (p) => <TicketCard event={p} />, toTicketCard],
  ['SquareEventCard', (p) => <SquareEventCard event={p} />, toCatalogCard],
  ['EventCard', (p) => <EventCard event={p} />, (c) => toEventCard(c, 'featured-new')],
  ['TrendingCard', (p) => <TrendingCard item={p} />, toTrendingCard],
]

const draw = (make, props) => render(<MemoryRouter>{make(props)}</MemoryRouter>).container

describe('home cards use the organizer poster when the API has one', () => {
  test.each(CARDS)('%s: posterUrl → <img src=poster>', (_name, Card, adapt) => {
    const img = draw(Card, adapt(API)).querySelector('img')
    expect(img).not.toBeNull()
    expect(img).toHaveAttribute('src', POSTER)
  })

  test.each(CARDS)('%s: no poster → striped placeholder (no <img>)', (_name, Card, adapt) => {
    expect(draw(Card, adapt(NO_POSTER)).querySelector('img')).toBeNull()
  })
})
