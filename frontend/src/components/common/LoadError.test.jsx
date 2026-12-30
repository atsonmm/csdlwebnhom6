import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { resetHomeCache } from '@/hooks/useHome'
import AppRoutes from '@/routes/AppRoutes'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

let down
beforeEach(() => {
  resetHomeCache()
  down = true
  const answer = fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/home': fixture('home'),
    '/events?*': fixture('event-list'),
  })
  api.mockReset()
  api.mockImplementation(async (path, ...rest) => {
    if (down && (path === '/home' || path.startsWith('/events'))) throw new Error('Mất mạng')
    return answer(path, ...rest)
  })
})

const open = (route) => renderPage(<AppRoutes />, { path: '*', route })
const retry = () => userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))

test('home: "Thử lại" loads every section again', async () => {
  open('/')
  await screen.findByRole('alert')
  expect(screen.queryByRole('heading', { name: 'Đang thịnh hành' })).toBeNull()
  down = false
  await retry()
  expect(await screen.findByRole('heading', { name: 'Đang thịnh hành' })).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  expect(screen.getAllByText(fixture('home').sections.hero[0].title).length).toBeGreaterThan(0)
})

test.each(['/su-kien?danh-muc=san-khau', '/thanh-pho/hn'])('%s: error is not shown as "no events", and "Thử lại" brings the list back', async (route) => {
  open(route)
  await screen.findByRole('alert')
  expect(screen.queryByText(/Chưa có sự kiện nào/)).toBeNull()
  expect(screen.queryByText(/^Tìm thấy/)).toBeNull()

  await retry() // vẫn mất mạng: báo lại, không treo
  await screen.findByRole('alert')

  down = false
  await retry()
  await screen.findByText(/^Tìm thấy/)
  expect(screen.queryByRole('alert')).toBeNull()
})
