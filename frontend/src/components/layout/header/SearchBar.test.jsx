import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { renderPage } from '@/test/renderApp'
import { pickSuggestions } from '@/hooks/useEventSuggestions'
import { addSearch, readSearches } from '@/utils/searchHistory'
import SearchBar from './SearchBar'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const [first] = fixture('event-list').events
const ev = (i, over) => ({ ...first, slug: `futsal-${i}`, title: `Futsal ${i}`, start: `2027-01-0${i}T19:30:00+07:00`, saleState: 'on-sale', ...over })

let at
const Spy = () => {
  at = useLocation().pathname
  return null
}
const onSubmit = vi.fn()
const onPick = vi.fn()
const show = () => renderPage(<><Spy /><SearchBar onSubmit={onSubmit} onPick={onPick} /></>, { path: '*', route: '/' })
const box = () => screen.getByRole('searchbox')

beforeEach(() => {
  vi.clearAllMocks()
  api.mockResolvedValue({ events: [ev(1, { saleState: 'ended' }), ...[2, 3, 4, 5, 6, 7].map((i) => ev(i))] })
})

test('typing suggests at most 5 real events, one request after the pause, and a click opens the event', async () => {
  show()
  await userEvent.type(box(), 'futsal')
  await userEvent.click(await screen.findByRole('option', { name: /Futsal 2/ }))
  expect(api.mock.calls.filter(([path]) => path.startsWith('/events'))).toHaveLength(1)
  expect(api).toHaveBeenCalledWith('/events?q=futsal&limit=200')
  expect(at).toBe('/su-kien/futsal-2')
  expect(onPick).toHaveBeenCalled()
  expect(readSearches()).toEqual(['Futsal 2'])
  expect(onSubmit).not.toHaveBeenCalled()
})

test('past events come after the others and the last row searches for everything', async () => {
  show()
  await userEvent.type(box(), 'futsal')
  await screen.findByRole('option', { name: /Futsal 2/ })
  expect(screen.getAllByRole('option')).toHaveLength(6)
  expect(screen.queryByRole('option', { name: /Futsal 1/ })).toBeNull()
  await userEvent.click(screen.getByRole('option', { name: 'Xem tất cả kết quả cho “futsal”' }))
  expect(onSubmit).toHaveBeenCalledWith('futsal')
})

test('arrow keys choose an event and Enter opens it', async () => {
  show()
  await userEvent.type(box(), 'futsal')
  await screen.findByRole('option', { name: /Futsal 2/ })
  await userEvent.keyboard('{ArrowDown}{ArrowDown}')
  expect(screen.getByRole('option', { name: /Futsal 3/ })).toHaveAttribute('aria-selected', 'true')
  await userEvent.keyboard('{Enter}')
  expect(at).toBe('/su-kien/futsal-3')
  expect(onSubmit).not.toHaveBeenCalled()
})

test('popular searches show before typing; when the server fails, Enter still searches', async () => {
  api.mockRejectedValue(new Error('mất mạng'))
  show()
  await userEvent.click(box())
  expect(screen.getByText('Tìm kiếm phổ biến')).toBeInTheDocument()
  await userEvent.type(box(), 'futsal')
  await vi.waitFor(() => expect(api).toHaveBeenCalledWith('/events?q=futsal&limit=200'))
  expect(screen.queryByRole('option')).toBeNull()
  await userEvent.keyboard('{Enter}')
  expect(onSubmit).toHaveBeenCalledWith('futsal')
})

test('only events whose title, venue or city has a word starting with the typed text are suggested, title first', () => {
  const list = [
    ev(1, { title: 'Thành Phố Mở Màng', venue: 'Đồi Sao Rơi', city: 'Đà Lạt' }),
    ev(2, { title: 'Vũ Trụ Đỏ', venue: 'Nhà hát Anh Đào', city: 'Hà Nội' }),
    ev(3, { title: 'Ánh Kim', venue: 'Vân Vũ', city: 'TP.HCM' }),
  ]
  const titles = (text) => pickSuggestions(list, text).map((e) => e.title)
  expect(titles('anh')).toEqual(['Ánh Kim', 'Vũ Trụ Đỏ'])
  expect(titles('da lat')).toEqual(['Thành Phố Mở Màng'])
  expect(titles('kim anh')).toEqual(['Ánh Kim'])
})

test('the history keeps the 5 latest searches without repeats', () => {
  ;['a', 'b', 'Đà Lạt', 'c', 'd', 'e', 'da lat'].forEach(addSearch)
  expect(readSearches()).toEqual(['da lat', 'e', 'd', 'c', 'b'])
  localStorage.setItem('search.recent', 'hỏng')
  expect(readSearches()).toEqual([])
})

test('recent searches can be searched again, removed one by one or all at once', async () => {
  ;['futsal', 'kịch', 'concert'].forEach(addSearch)
  show()
  await userEvent.click(box())
  await userEvent.click(screen.getByRole('button', { name: 'Xoá “kịch” khỏi lịch sử' }))
  expect(screen.queryByRole('button', { name: 'kịch' })).toBeNull()
  expect(readSearches()).toEqual(['concert', 'futsal'])
  await userEvent.click(screen.getByRole('button', { name: 'futsal' }))
  expect(onSubmit).toHaveBeenCalledWith('futsal')
  expect(readSearches()).toEqual(['futsal', 'concert'])
  await userEvent.clear(box())
  await userEvent.click(box())
  await userEvent.click(screen.getByRole('button', { name: 'Xoá tất cả' }))
  expect(screen.queryByText('Tìm gần đây')).toBeNull()
  expect(readSearches()).toEqual([])
})
