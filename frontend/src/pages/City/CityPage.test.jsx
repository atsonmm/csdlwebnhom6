import { screen, within } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import AppRoutes from '@/routes/AppRoutes'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const [first] = fixture('event-list').events
const ev = (slug, city) => ({ ...first, slug, title: slug, city })

beforeEach(() => {
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/events?*': { events: [ev('o-sai-gon', 'TP.HCM'), ev('o-ha-noi', 'Hà Nội'), ev('o-da-lat', 'Đà Lạt'), ev('o-hue', 'Huế')] },
  }))
})

let at
const Spy = () => {
  at = useLocation().pathname
  return null
}
const open = (route) => renderPage(<><Spy /><AppRoutes /></>, { path: '*', route })
const titles = () => within(screen.getByRole('main')).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)

test('"Nơi khác" lists every event outside the two big cities', async () => {
  open('/thanh-pho/khac')
  await screen.findByText('Tìm thấy 2 sự kiện')
  expect(titles()).toEqual(['o-da-lat', 'o-hue'])
  expect(within(screen.getByRole('tablist', { name: 'Chọn thành phố' })).getAllByRole('tab').map((x) => x.textContent))
    .toEqual(['TP. Hồ Chí Minh', 'Hà Nội', 'Nơi khác'])
})

test('the old Đà Lạt address moves to "Nơi khác"', async () => {
  open('/thanh-pho/dl')
  await screen.findByRole('heading', { level: 1, name: 'Nơi khác' })
  expect(at).toBe('/thanh-pho/khac')
})
