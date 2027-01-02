import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import ResaleMarketPage from './ResaleMarketPage'
import SellerResalePage from './SellerResalePage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const ev = (slug, title, city, minPrice, resaleCount) => ({ slug, title, city, venue: 'Nhà hát', posterUrl: null, bannerUrl: null,
  start: '2026-12-30T19:30:00+07:00', startTime: '19:30', minPrice, resaleCount })
const EVENTS = [ev('dem-nhac', 'Đêm Nhạc', 'Hà Nội', 900000, 2), ev('kich', 'Kịch Mùa Thu', 'TP.HCM', 200000, 1), ev('da-lat', 'Nhạc Trên Đồi', 'Đà Lạt', 500000, 4)]
let events

beforeEach(() => {
  events = () => ({ events: structuredClone(EVENTS) })
  api.mockReset()
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/resale/events': () => events() }))
})
const open = (route = '/ve-ban-lai') => renderPage(<ResaleMarketPage />, { path: '/ve-ban-lai', route })
const titles = () => screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent)

test('each event is one card with its count and lowest price, leading to its resale tickets', async () => {
  open()
  const card = await screen.findByRole('link', { name: /Đêm Nhạc/ })
  expect(card).toHaveAttribute('href', '/su-kien/dem-nhac/ban-lai')
  expect(card).toHaveTextContent(/900\.000/)
  expect(within(card).getByText('2 vé')).toBeInTheDocument()
  expect(titles()).toEqual(['Đêm Nhạc', 'Kịch Mùa Thu', 'Nhạc Trên Đồi'])
})

test('search without accents, filter by city, sort by price, then clear', async () => {
  open()
  await userEvent.type(await screen.findByRole('searchbox'), 'nhac ')
  expect(titles()).toEqual(['Đêm Nhạc', 'Nhạc Trên Đồi'])
  await userEvent.selectOptions(screen.getByLabelText('Sắp xếp'), 'gia')
  expect(titles()).toEqual(['Nhạc Trên Đồi', 'Đêm Nhạc'])
  await userEvent.selectOptions(screen.getByLabelText('Thành phố'), 'khac')
  expect(titles()).toEqual(['Nhạc Trên Đồi'])
  await userEvent.selectOptions(screen.getByLabelText('Thành phố'), 'hcm')
  expect(titles()).toEqual([])
  await userEvent.click(screen.getByRole('button', { name: 'Xoá bộ lọc' }))
  expect(titles()).toHaveLength(3)
})

test('filters come from the address, so Back keeps them', async () => {
  open('/ve-ban-lai?tp=hn')
  await screen.findByRole('link', { name: /Đêm Nhạc/ })
  expect(titles()).toEqual(['Đêm Nhạc'])
})

test('nothing for sale: says so and leads home; an error can be retried', async () => {
  events = () => { throw new Error('mạng') }
  open()
  const retry = await screen.findByRole('button', { name: 'Thử lại' })
  events = () => ({ events: [] })
  await userEvent.click(retry)
  expect(await screen.findByText('Hiện chưa có vé nào đang bán lại.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/')
})

test('the seller page points buyers here even before signing in', async () => {
  renderPage(<SellerResalePage />)
  expect(await screen.findByRole('link', { name: /Mua vé bán lại/ })).toHaveAttribute('href', '/ve-ban-lai')
})
