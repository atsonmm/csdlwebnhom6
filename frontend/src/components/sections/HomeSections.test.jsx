import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import { resetHomeCache } from '@/hooks/useHome'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import CategoryRow from './CategoryRow'
import CityExplorer from './CityExplorer'
import FeaturedEvents from './FeaturedEvents'
import HeroBanner from './HeroBanner'
import MoreCategoryRows from './MoreCategoryRows'
import TrendingEvents from './TrendingEvents'
import HomePage from '@/pages/Home/HomePage'
import WeekendSchedule from './WeekendSchedule'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const HOME = fixture('home')
const S = HOME.sections

beforeEach(() => {
  resetHomeCache()
  api.mockReset()
  api.mockImplementation(async (path) => {
    if (path === '/home') return HOME
    throw new Error(`unexpected ${path}`)
  })
})

const show = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>)

test('HeroBanner: banner from API with link by slug', async () => {
  show(<HeroBanner />)
  const title = (await screen.findAllByText(S.hero[0].title))[0]
  expect(title.closest('article').querySelector(`a[href="/su-kien/${S.hero[0].slug}"]`)).not.toBeNull()
})

test('HeroBanner: arrows sit in the same row as the dots, so the row cannot cover them', async () => {
  show(<HeroBanner />)
  const row = (await screen.findByRole('button', { name: 'Tới banner 1' })).parentElement
  const names = [...row.children].map((b) => b.getAttribute('aria-label'))
  expect([names[0], names.at(-1)]).toEqual(['Banner trước', 'Banner tiếp theo'])
  expect(row.className).not.toMatch(/inset-x-0/)
})

test('FeaturedEvents: upcoming tab then new tab', async () => {
  show(<FeaturedEvents />)
  for (const c of S['featured-upcoming']) expect(await screen.findByText(c.title)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('tab', { name: 'Mới mở bán' }))
  for (const c of S['featured-new']) expect(await screen.findByText(c.title)).toBeInTheDocument()
})

test('FeaturedEvents: the button under the tabs opens the full event list', () => {
  show(<FeaturedEvents />)
  expect(screen.getByRole('link', { name: 'Xem tất cả sự kiện →' })).toHaveAttribute('href', '/su-kien')
})

test('TrendingEvents: 4 items, link by slug', async () => {
  show(<TrendingEvents />)
  const link = (await screen.findByText(S.trending[0].title)).closest('a')
  expect(link).toHaveAttribute('href', `/su-kien/${S.trending[0].slug}`)
  for (const c of S.trending) expect(screen.getByText(c.title)).toBeInTheDocument()
})

test('TrendingEvents: arrows appear only on the side that still has events', async () => {
  show(<TrendingEvents />)
  const row = (await screen.findByText(S.trending[0].title)).closest('.overflow-x-auto')
  const size = (scrollLeft) => {
    for (const [k, value] of Object.entries({ scrollLeft, clientWidth: 1000, scrollWidth: 3000 })) Object.defineProperty(row, k, { value, configurable: true })
    fireEvent.scroll(row)
  }
  const arrows = () => ['Sự kiện trước', 'Sự kiện tiếp theo'].map((name) => screen.queryByRole('button', { name }) !== null)
  row.scrollBy = vi.fn()
  size(0)
  expect(arrows()).toEqual([false, true])
  await userEvent.click(screen.getByRole('button', { name: 'Sự kiện tiếp theo' }))
  expect(row.scrollBy).toHaveBeenCalledWith({ left: 800, behavior: 'smooth' })
  size(800)
  expect(arrows()).toEqual([true, true])
  size(2000)
  expect(arrows()).toEqual([true, false])
})

test('TrendingEvents: nothing coming up hides the whole block', async () => {
  api.mockResolvedValue({ sections: { ...S, trending: [] } })
  const { container } = show(<TrendingEvents />)
  await vi.waitFor(() => expect(container).toBeEmptyDOMElement())
})

test('WeekendSchedule: weekend rows, then month rows', async () => {
  show(<WeekendSchedule />)
  for (const c of S['schedule-weekend']) expect(await screen.findByText(c.title)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('tab', { name: 'Tháng này' }))
  for (const c of S['schedule-month']) expect(await screen.findByText(c.title)).toBeInTheDocument()
})

test('CategoryRow: only that category, at most 4', async () => {
  show(<CategoryRow id="nhac-song" title="Nhạc sống" marker="bg-tomato" category="nhac-song" />)
  const expected = S.catalog.filter((c) => c.category === 'nhac-song').slice(0, 4)
  for (const c of expected) expect((await screen.findAllByText(c.title)).length).toBeGreaterThan(0)
  const other = S.catalog.find((c) => c.category !== 'nhac-song')
  expect(screen.queryByText(other.title)).toBeNull()
})

test('CategoryRow: "Xem tất cả" opens the event list of that category', () => {
  show(<CategoryRow id="san-khau" title="Sân khấu" category="san-khau" />)
  expect(screen.getByRole('link', { name: 'Xem tất cả →' })).toHaveAttribute('href', '/su-kien?danh-muc=san-khau')
})

test('MoreCategoryRows: a row for each other category that has events, upcoming first, at most 4', async () => {
  const [first] = fixture('event-list').events
  const ev = (slug, category, saleState = 'on-sale') => ({ ...first, slug, title: slug, category, saleState })
  api.mockResolvedValue({
    events: [ev('da-dien', 'the-thao', 'ended'), ...[1, 2, 3, 4].map((i) => ev(`bong-${i}`, 'the-thao')), ev('nhac', 'nhac-song'), ev('rieng', 'khac', 'ended')],
  })
  show(<MoreCategoryRows />)
  await screen.findByRole('heading', { name: 'Thể thao' })
  expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Thể thao', 'Khác'])
  expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['bong-1', 'bong-2', 'bong-3', 'bong-4', 'rieng'])
  expect(screen.getAllByRole('link', { name: 'Xem tất cả →' })[0]).toHaveAttribute('href', '/su-kien?danh-muc=the-thao')
})

test('CityExplorer: default city shows only its own events', async () => {
  show(<CityExplorer />)
  const hcm = S.catalog.filter((c) => c.meta.cityId === 'hcm' && c.saleState !== 'ended')
  for (const c of hcm.slice(0, hcm.length < 5 ? hcm.length : 5)) expect((await screen.findAllByText(c.title)).length).toBeGreaterThan(0)
  const hn = S.catalog.find((c) => c.meta.cityId === 'hn')
  expect(screen.queryByText(hn.title)).toBeNull()
})

test('CityExplorer: only two big cities, every other place is under "Nơi khác"', async () => {
  show(<CityExplorer />)
  const tabs = within(screen.getByRole('tablist', { name: 'Lọc theo thành phố' })).getAllByRole('tab')
  expect(tabs).toHaveLength(3)
  await userEvent.click(tabs[2])
  const others = S.catalog.filter((c) => !['TP.HCM', 'Hà Nội'].includes(c.city))
  expect(others.some((c) => c.city === 'Đà Lạt')).toBe(true)
  const upcoming = others.filter((c) => c.saleState !== 'ended')
  for (const c of upcoming.slice(0, 5)) expect((await screen.findAllByText(c.title)).length).toBeGreaterThan(0)
  expect(screen.getByRole('link', { name: 'Hiện tất cả →' })).toHaveAttribute('href', '/thanh-pho/khac')
})

test('one /api/home request shared by all sections', async () => {
  show(<><TrendingEvents /><FeaturedEvents /></>)
  await screen.findByText(S.trending[0].title)
  expect(api).toHaveBeenCalledTimes(1)
})

test('API error: one message at the banner, the sections that need the data are hidden', async () => {
  api.mockImplementation(async () => {
    throw new Error('Không kết nối được máy chủ.')
  })
  show(<HomePage />)
  await waitFor(() => expect(document.querySelector('[data-skeleton]')).toBeNull())
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Bản tin TicketNow'])
})

/** Trang chủ trả về các khu đã sửa, kho sự kiện trả về `events` */
const answer = (sections, events = async () => ({ events: [] })) => {
  resetHomeCache()
  api.mockImplementation(async (path) => (path === '/home' ? { sections: { ...S, ...sections } } : events()))
}

test('empty category row and empty schedule are hidden', async () => {
  answer({ catalog: [], 'schedule-weekend': [], 'schedule-month': [] })
  show(<><CategoryRow id="nhac-song" title="Nhạc sống" category="nhac-song" /><WeekendSchedule /></>)
  await waitFor(() => expect(screen.queryByRole('heading')).toBeNull())
})

test('an empty tab says so and the other tab still works', async () => {
  answer({ 'featured-upcoming': [], 'schedule-weekend': [] })
  show(<><FeaturedEvents /><WeekendSchedule /></>)
  expect(await screen.findByText('Chưa có sự kiện nào trong mục này.')).toBeInTheDocument()
  expect(screen.getByText('Chưa có lịch diễn nào trong thời gian này.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('tab', { name: 'Tháng này' }))
  expect(screen.queryByText('Chưa có lịch diễn nào trong thời gian này.')).toBeNull()
  expect(screen.getByText(S['schedule-month'][0].title)).toBeInTheDocument()
})

test('CityExplorer: tops up from the catalogue to whole rows of five, past events left out', async () => {
  const make = (n, saleState = 'on-sale') => ({ ...S.catalog[0], slug: `kho-${n}`, title: `Kho ${n}`, city: 'TP.HCM', saleState })
  answer({ catalog: [make(0, 'ended'), make(1)] }, async () => ({ events: [make(1), make(2), make(3), make(4), make(5), make(6), make(7)] }))
  show(<CityExplorer />)
  await screen.findByText('Kho 5')
  expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Kho 1', 'Kho 2', 'Kho 3', 'Kho 4', 'Kho 5'])
})

test('CityExplorer: empty city says so; unpicked events of a city still show; failed count shows no number', async () => {
  answer({ catalog: [] })
  const { unmount } = show(<CityExplorer />)
  expect(await screen.findByText('Chưa có sự kiện nào ở thành phố này.')).toBeInTheDocument()
  unmount()

  answer({ catalog: [] }, async () => ({ events: [{ ...S.catalog[0], title: 'Trong kho', city: 'TP.HCM' }] }))
  const second = show(<CityExplorer />)
  expect(await screen.findByText('Trong kho')).toBeInTheDocument()
  second.unmount()

  answer({}, async () => { throw new Error('Mất mạng') })
  show(<CityExplorer />)
  await waitFor(() => expect(document.querySelector('[data-skeleton]')).toBeNull())
  expect(screen.queryByText(/SỰ KIỆN/)).toBeNull()
  expect(screen.queryByText('Chưa có sự kiện nào ở thành phố này.')).toBeNull()
})
