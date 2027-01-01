import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import CommunityEvents from './CommunityEvents'
import FilterResults from './FilterResults'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const SEARCH = fixture('search-da-lat')
const LIST = fixture('event-list')

beforeEach(() => {
  api.mockReset()
})

const show = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>)

test('FilterResults (search) asks the API with q and lists results', async () => {
  api.mockResolvedValue(SEARCH)
  show(<FilterResults query="da lat" onClear={() => {}} />)
  expect(await screen.findByText(`Tìm thấy ${SEARCH.events.length} sự kiện`)).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith('/events?q=da+lat&limit=200')
  const link = screen.getAllByText(SEARCH.events[0].title)[0].closest('a')
  expect(link).toHaveAttribute('href', `/su-kien/${SEARCH.events[0].slug}`)
})

test('FilterResults (category) asks the API with category', async () => {
  api.mockResolvedValue({ events: LIST.events.filter((e) => e.category === 'san-khau') })
  show(<FilterResults category="san-khau" onClear={() => {}} />)
  await screen.findByText(/Tìm thấy/)
  expect(api).toHaveBeenCalledWith('/events?category=san-khau&limit=200')
})

test('FilterResults: no results → empty message', async () => {
  api.mockResolvedValue({ events: [] })
  show(<FilterResults query="khong co gi" onClear={() => {}} />)
  expect(await screen.findByText('Chưa có sự kiện nào…')).toBeInTheDocument()
})

test('CommunityEvents lists approved organizer events newest first', async () => {
  api.mockResolvedValue({ events: LIST.events.slice(0, 2) })
  show(<CommunityEvents />)
  expect((await screen.findAllByText(LIST.events[0].title)).length).toBeGreaterThan(0)
  expect(api).toHaveBeenCalledWith('/events?organizer=1&sort=reviewed&limit=60')
})

test('CommunityEvents fills whole rows of four and skips past events', async () => {
  const make = (n, saleState) => ({ ...LIST.events[0], slug: `moi-${n}`, title: `Mới ${n}`, saleState })
  api.mockResolvedValue({ events: [make(0, 'ended'), ...[1, 2, 3, 4, 5].map((n) => make(n, 'on-sale'))] })
  show(<CommunityEvents />)
  await screen.findByText('Mới 1')
  expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Mới 1', 'Mới 2', 'Mới 3', 'Mới 4'])
})

test('CommunityEvents hides itself when there are none', async () => {
  api.mockResolvedValue({ events: [] })
  const { container } = show(<CommunityEvents />)
  await new Promise((r) => setTimeout(r, 0))
  expect(container.textContent).toBe('')
})
