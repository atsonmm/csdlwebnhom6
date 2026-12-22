import { act, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useCheckinFeed } from '@/hooks/useCheckinFeed'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import GateView from './GateView'

vi.mock('@/services/api', () => ({ api: vi.fn() }))
vi.mock('./QrScanner', () => ({ default: () => <div data-testid="camera" /> }))

const T = (over = {}) => ({
  code: 'K7QF-29XM', orderId: 'TNP9A4A8DA', eventId: 42, eventTitle: 'Đêm Nhạc Đang Bán', showId: '20261230-1930', startsAt: '2026-12-30T19:30:00+07:00',
  tierName: 'VIP', seat: 'Hàng B · Ghế 12', buyerName: 'Lê Thu Hà', checkedInAt: '2026-12-30T19:05:00+07:00', ...over,
})
let feed
let feedCalls

beforeEach(() => {
  feedCalls = 0
  feed = { items: [T(), T({ code: 'BBBB-2222', seat: null, tierName: 'Thường', buyerName: 'An', checkedInAt: '2026-12-30T19:01:00+07:00' })],
           shows: [{ eventId: 42, eventTitle: 'Đêm Nhạc Đang Bán', showId: '20261230-1930', startsAt: '2026-12-30T19:30:00+07:00', checkedIn: 2, total: 5, lastCheckedInAt: '2026-12-30T19:05:00+07:00' }] }
  window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })
  api.mockReset()
  api.mockImplementation(
    fakeApi({
      '/auth/me': { user: { id: 7, name: 'BTC', role: 'organizer' } },
      '/orders': { orders: [] },
      '/organizer/checkins*': () => { feedCalls += 1; return feed },
      '/organizer/checkin': () => ({ result: 'checked-in', ticket: T(), showToday: true, progress: { checkedIn: 3, total: 5 } }),
    }),
  )
})
afterEach(() => {
  delete window.matchMedia
  vi.useRealTimers()
})

test('desktop gate desk shows the tickets already checked in from the server — also those scanned on a phone', async () => {
  renderPage(<GateView />)
  const list = await screen.findByRole('list', { name: 'Vé đã soát (mọi thiết bị)' })
  const rows = within(list).getAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(rows[0]).toHaveTextContent('K7QF-29XM')
  expect(rows[0]).toHaveTextContent('VIP · Hàng B · Ghế 12 · Lê Thu Hà')
  expect(rows[1]).toHaveTextContent('BBBB-2222')
  expect(screen.getByText('Chưa soát vé nào trong phiên này.')).toBeInTheDocument() // phiên của trình duyệt này vẫn trống
})

test('progress per show comes from the server without scanning anything on this computer', async () => {
  renderPage(<GateView />)
  const list = await screen.findByRole('list', { name: 'Tiến độ theo suất' })
  expect(list).toHaveTextContent('Đêm Nhạc Đang Bán')
  expect(list).toHaveTextContent('2/5 vé')
  expect(list).toHaveTextContent(/soát gần nhất lúc 19:05/)
})

test('after scanning on this computer the feed is reloaded right away', async () => {
  renderPage(<GateView />)
  await screen.findByRole('list', { name: 'Vé đã soát (mọi thiết bị)' })
  const before = feedCalls
  feed = { ...feed, items: [T({ code: 'NEW1-0001', checkedInAt: '2026-12-30T19:10:00+07:00' }), ...feed.items] }
  await userEvent.type(screen.getByRole('textbox', { name: 'Mã vé' }), 'new1-0001{Enter}')
  await waitFor(() => expect(feedCalls).toBeGreaterThan(before))
  const list = await screen.findByRole('list', { name: 'Vé đã soát (mọi thiết bị)' })
  await waitFor(() => expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('NEW1-0001'))
})

test('server error: the panel explains it and the rest of the gate still works', async () => {
  api.mockImplementation(
    fakeApi({
      '/auth/me': { user: { id: 7, role: 'organizer' } },
      '/orders': { orders: [] },
      '/organizer/checkins*': () => { throw Object.assign(new Error('Máy chủ bận'), { status: 500 }) },
    }),
  )
  renderPage(<GateView />)
  expect(await screen.findByText(/Không tải được từ máy chủ: Máy chủ bận/)).toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Mã vé' })).toBeInTheDocument()
})

test('useCheckinFeed polls every 8 s while the tab is visible and not while it is hidden', async () => {
  vi.useFakeTimers()
  api.mockResolvedValue({ items: [], shows: [] })
  const { unmount } = renderHook(() => useCheckinFeed())
  await act(async () => { await Promise.resolve() })
  expect(api).toHaveBeenCalledTimes(1)
  await act(async () => { vi.advanceTimersByTime(8000); await Promise.resolve() })
  expect(api).toHaveBeenCalledTimes(2)
  const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  await act(async () => { vi.advanceTimersByTime(8000); await Promise.resolve() })
  expect(api).toHaveBeenCalledTimes(2)
  vis.mockRestore()
  unmount()
  await act(async () => { vi.advanceTimersByTime(16000); await Promise.resolve() })
  expect(api).toHaveBeenCalledTimes(2)
})