import { screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { resetHomeCache } from '@/hooks/useHome'
import AppRoutes from '@/routes/AppRoutes'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const ANSWERS = {
  '/auth/me': { user: null },
  '/orders': { orders: [] },
  '/home': fixture('home'),
  '/events?*': fixture('event-list'),
}
let release
let fail
const isEventData = (path) => path === '/home' || path.startsWith('/events')

/** Dữ liệu sự kiện chỉ về khi gọi release() / fail() */
beforeEach(() => {
  resetHomeCache()
  const gate = new Promise((resolve, reject) => {
    release = resolve
    fail = () => reject(new Error('Mất mạng'))
  })
  gate.catch(() => {})
  const answer = fakeApi(ANSWERS)
  api.mockReset()
  api.mockImplementation(async (path, ...rest) => {
    if (isEventData(path)) await gate
    return answer(path, ...rest)
  })
})

const open = (route) => renderPage(<AppRoutes />, { path: '*', route })
const count = (shape) => document.querySelectorAll(`[data-skeleton="${shape}"]`).length
const any = () => document.querySelectorAll('[data-skeleton]').length

test('home: skeletons in place of the banner and every row, gone once the data arrives', async () => {
  open('/')
  await waitFor(() => expect(count('hero')).toBe(1))
  expect([count('poster'), count('trending'), count('ticket'), count('schedule'), count('square')]).toEqual([4, 4, 8, 4, 5])
  release()
  await waitFor(() => expect(any()).toBe(0))
  expect(screen.getAllByText(fixture('home').sections.trending[0].title).length).toBeGreaterThan(0)
})

test('home: skeletons do not stay when the data fails to load', async () => {
  open('/')
  await waitFor(() => expect(count('hero')).toBe(1))
  fail()
  await waitFor(() => expect(any()).toBe(0))
  expect(screen.getByRole('alert')).toHaveTextContent('Không tải được sự kiện')
})

test.each(['/su-kien', '/thanh-pho/hn'])('%s: eight skeleton cards, then the real ones', async (route) => {
  open(route)
  await waitFor(() => expect(count('ticket')).toBe(8))
  release()
  await screen.findByText(/^Tìm thấy/)
  expect(any()).toBe(0)
})

test('event page: skeleton while loading', async () => {
  open('/su-kien/bat-ky')
  await waitFor(() => expect(count('event')).toBe(1))
  expect(screen.getByText('Đang tải…')).toBeInTheDocument()
})
