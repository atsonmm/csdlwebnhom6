import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import { resetHomeCache } from '@/hooks/useHome'
import AppRoutes from '@/routes/AppRoutes'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

beforeEach(() => {
  resetHomeCache()
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/home': fixture('home'),
    '/events?*': fixture('event-list'),
  }))
})

let at
const Spy = () => {
  const { pathname, search } = useLocation()
  at = pathname + search
  return null
}
const open = (route) => renderPage(<><Spy /><AppRoutes /></>, { path: '*', route })
const box = () => screen.getAllByRole('searchbox', { name: 'Tìm kiếm sự kiện' })[0]
const bar = () => within(screen.getByRole('navigation', { name: 'Danh mục sự kiện' }))

test('opening the address of a category shows that category', async () => {
  open('/su-kien?danh-muc=san-khau')
  await screen.findByText(/^Tìm thấy/)
  expect(api).toHaveBeenCalledWith('/events?category=san-khau&limit=200')
  expect(bar().getByRole('button', { name: 'Sân khấu & Nghệ thuật' })).toHaveAttribute('aria-pressed', 'true')
  expect(document.title).toBe('Sân khấu & Nghệ thuật · TicketNow')
})

test('opening the address of a search shows its results and keeps the words in the search box', async () => {
  open('/su-kien?q=da+lat')
  await screen.findByText(/^Tìm thấy/)
  expect(api).toHaveBeenCalledWith('/events?q=da+lat&limit=200')
  expect(box()).toHaveValue('da lat')
})

test('searching, then choosing a category, changes the address and empties the search box', async () => {
  open('/')
  await userEvent.type(box(), 'đà lạt & huế{Enter}')
  expect(new URLSearchParams(at.split('?')[1]).get('q')).toBe('đà lạt & huế')
  await userEvent.click(bar().getByRole('button', { name: 'Thể thao' }))
  expect(at).toBe('/su-kien?danh-muc=the-thao')
  expect(box()).toHaveValue('')
  await userEvent.click(bar().getByRole('button', { name: 'Tất cả' }))
  expect(at).toBe('/su-kien')
})

test('old links /?danh-muc=… go to the new address', async () => {
  open('/?danh-muc=nhac-song')
  await waitFor(() => expect(at).toBe('/su-kien?danh-muc=nhac-song'))
})

test('without a filter the page lists every event, with nothing to clear', async () => {
  open('/su-kien')
  await screen.findByText(/^Tìm thấy/)
  expect(api).toHaveBeenCalledWith('/events?limit=200')
  expect(screen.getByRole('heading', { name: 'Tất cả sự kiện' })).toBeInTheDocument()
  expect(document.title).toBe('Tất cả sự kiện · TicketNow')
  expect(bar().getByRole('button', { name: 'Tất cả' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.queryByRole('button', { name: 'Xoá bộ lọc' })).toBeNull()
})

test('"Xoá bộ lọc" leads to every event', async () => {
  open('/su-kien?q=da+lat')
  await userEvent.click(await screen.findByRole('button', { name: 'Xoá bộ lọc' }))
  expect(at).toBe('/su-kien')
})

test('an unknown category in the address shows every event', async () => {
  open('/su-kien?danh-muc=khong-co')
  expect(await screen.findByRole('heading', { name: 'Tất cả sự kiện' })).toBeInTheDocument()
})

test('on the home page no category is marked as chosen', () => {
  open('/')
  expect(bar().getByRole('button', { name: 'Tất cả' })).toHaveAttribute('aria-pressed', 'false')
})

test('the filters narrow the list, go into the address and can be cleared', async () => {
  const events = fixture('event-list').events
  const city = events[0].city
  open('/su-kien')
  await screen.findByText(`Tìm thấy ${events.length} sự kiện`)
  await userEvent.selectOptions(screen.getByLabelText('Thành phố'), city)
  expect(new URLSearchParams(at.split('?')[1]).get('thanh-pho')).toBe(city)
  expect(screen.getByText(`Tìm thấy ${events.filter((e) => e.city === city).length} sự kiện`)).toBeInTheDocument()
  // đổi danh mục vẫn giữ ô lọc; "Tất cả" bỏ hết
  await userEvent.click(bar().getByRole('button', { name: 'Thể thao' }))
  expect(new URLSearchParams(at.split('?')[1]).get('thanh-pho')).toBe(city)
  await userEvent.click(bar().getByRole('button', { name: 'Tất cả' }))
  expect(at).toBe('/su-kien')
})

test('filters from the address are applied; no match offers to clear them', async () => {
  open('/su-kien?ngay=tu-chon&tu=1999-01-01&den=1999-01-02')
  expect(await screen.findByText('Không có sự kiện khớp bộ lọc. Thử nới bớt điều kiện nhé.')).toBeInTheDocument()
  expect(screen.getByLabelText('Từ ngày')).toHaveValue('1999-01-01')
  await userEvent.click(screen.getAllByRole('button', { name: 'Xoá bộ lọc' }).at(-1))
  expect(at).toBe('/su-kien')
})

test('the chosen order goes into the address and survives a category change', async () => {
  open('/su-kien')
  await screen.findByText(/^Tìm thấy/)
  await userEvent.selectOptions(screen.getByLabelText('Sắp xếp'), 'Giá thấp → cao')
  expect(at).toBe('/su-kien?sap-xep=gia-tang')
  await userEvent.click(bar().getByRole('button', { name: 'Thể thao' }))
  expect(at).toBe('/su-kien?danh-muc=the-thao&sap-xep=gia-tang')
  expect(screen.getByLabelText('Sắp xếp')).toHaveValue('gia-tang')
})

test('"Xem thêm" shows 12 more each time, keeps the count in the address and starts over when the order changes', async () => {
  const [first] = fixture('event-list').events
  const events = Array.from({ length: 30 }, (_, i) => ({ ...first, slug: `su-kien-${i}`, title: `Sự kiện ${i}` }))
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/home': fixture('home'), '/events?*': { events } }))
  open('/su-kien')
  const cards = () => screen.getAllByRole('heading', { name: /^Sự kiện \d+$/ }).length
  expect(await screen.findByText('Đang hiện 12 / 30 sự kiện')).toBeInTheDocument()
  expect(cards()).toBe(12)
  await userEvent.click(screen.getByRole('button', { name: 'Xem thêm' }))
  expect(at).toBe('/su-kien?trang=2')
  expect(cards()).toBe(24)
  await userEvent.click(screen.getByRole('button', { name: 'Xem thêm' }))
  expect(cards()).toBe(30)
  expect(screen.queryByRole('button', { name: 'Xem thêm' })).toBeNull()
  await userEvent.selectOptions(screen.getByLabelText('Sắp xếp'), 'Giá thấp → cao')
  expect(at).toBe('/su-kien?sap-xep=gia-tang')
  expect(cards()).toBe(12)
})
