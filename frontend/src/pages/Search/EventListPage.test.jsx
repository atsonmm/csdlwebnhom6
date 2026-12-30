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
  expect(at).toBe('/')
})

test('old links /?danh-muc=… go to the new address', async () => {
  open('/?danh-muc=nhac-song')
  await waitFor(() => expect(at).toBe('/su-kien?danh-muc=nhac-song'))
})

test('without a usable filter the page goes back home', async () => {
  open('/su-kien?danh-muc=khong-co')
  await waitFor(() => expect(at).toBe('/'))
})
