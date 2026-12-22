import { act, renderHook, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigationType } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/common/Toast'
import { api } from '@/services/api'
import { fakeApi } from '@/test/renderApp'
import { useCheckout } from './useCheckout'
import { LEAVE_BACK } from './useLeaveGuard'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const NOW = Date.now()
const hold = (leftMs, over = {}) => ({
  id: 'TNHOLD0001', status: 'pending', slug: 'ev-1', showId: 's1', title: 'Kịch', items: [], seats: [],
  subtotal: 100000, discount: 0, total: 100000, buyer: null, answers: {},
  serverNow: new Date(NOW).toISOString(), expiresAt: new Date(NOW + leftMs).toISOString(), ...over,
})
const gone = (status) => () => Promise.reject(Object.assign(new Error('Đơn giữ chỗ đã hết hạn'), { status }))
let deleted = 0
let where = ''
let navType = ''

function Probe() {
  where = useLocation().pathname + useLocation().search
  navType = useNavigationType()
  return null
}
const wrapper = ({ children }) => (
  <MemoryRouter initialEntries={['/dat-ve/TNHOLD0001/cau-hoi']}>
    <ToastProvider>
      <Probe />
      {children}
    </ToastProvider>
  </MemoryRouter>
)

function serve(routes) {
  api.mockImplementation(fakeApi({
    '/orders/TNHOLD0001/hold': (path, opts) => {
      if (opts.method === 'DELETE') {
        deleted += 1
        return {}
      }
      return routes.hold()
    },
    '/orders': { orders: [] },
    ...routes.extra,
  }))
}

beforeEach(() => {
  api.mockReset()
  window.sessionStorage.clear()
  deleted = 0
  where = ''
})

test('ready: exposes the hold and a running countdown from the server clock', async () => {
  serve({ hold: () => ({ hold: hold(14 * 60_000 + 30_000) }) })
  const { result } = renderHook(() => useCheckout('TNHOLD0001'), { wrapper })
  await waitFor(() => expect(result.current.status).toBe('ready'))
  expect(result.current.left).toMatchObject({ minutes: 14, done: false })
  expect(result.current.pickPath).toBe('/su-kien/ev-1/dat-ve?suat=s1')
})

test('time is up → releases the hold, tells the buyer and goes back to the remembered picker', async () => {
  window.sessionStorage.setItem('tn:pick:TNHOLD0001', '/su-kien/ev-1/dat-ve?suat=s2')
  serve({ hold: () => ({ hold: hold(0) }) })
  renderHook(() => useCheckout('TNHOLD0001'), { wrapper })
  await waitFor(() => expect(where).toBe('/su-kien/ev-1/dat-ve?suat=s2'))
  expect(deleted).toBe(1) // nhả giữ chỗ ngay, không chờ vòng dọn của máy chủ
})

test('410 and the order is not paid → back to the picker (falls back to home without a remembered path)', async () => {
  serve({ hold: gone(410) })
  renderHook(() => useCheckout('TNHOLD0001'), { wrapper })
  await waitFor(() => expect(where).toBe('/'))
})

test('410 but the order is already paid (reload after paying) → go to "Vé của tôi", not an expiry message', async () => {
  serve({ hold: gone(410), extra: { '/orders': { orders: [{ id: 'TNHOLD0001', status: 'paid' }] } } })
  renderHook(() => useCheckout('TNHOLD0001'), { wrapper })
  await waitFor(() => expect(where).toBe('/ve-cua-toi'))
})

test('guard: leaving releases the hold, then goes to the wanted page; BACK goes to the picker', async () => {
  serve({ hold: () => ({ hold: hold(10 * 60_000) }) })
  const { result, rerender } = renderHook(() => useCheckout('TNHOLD0001'), { wrapper })
  await waitFor(() => expect(result.current.status).toBe('ready'))
  result.current.guard.request('/ve-cua-toi')
  rerender()
  await waitFor(() => expect(result.current.guard.open).toBe(true))
  await result.current.guard.leave()
  expect(deleted).toBe(1)
  await waitFor(() => expect(where).toBe('/ve-cua-toi'))
})

test('done: nothing is guarded and no expiry redirect happens after paying', async () => {
  serve({ hold: () => ({ hold: hold(0) }) })
  const { result } = renderHook(() => useCheckout('TNHOLD0001', { done: true }), { wrapper })
  await waitFor(() => expect(result.current.status).toBe('ready'))
  const unload = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(unload)
  expect(unload.defaultPrevented).toBe(false)
  expect(where).toBe('/dat-ve/TNHOLD0001/cau-hoi')
  expect(deleted).toBe(0)
})

test('Back → "Hủy đơn": goes to the picker by REPLACING the page, so pressing Back there cannot bounce into the dead order', async () => {
  window.sessionStorage.setItem('tn:pick:TNHOLD0001', '/su-kien/ev-1/dat-ve?suat=s1')
  serve({ hold: () => ({ hold: hold(10 * 60_000) }) })
  const { result, rerender } = renderHook(() => useCheckout('TNHOLD0001'), { wrapper })
  await waitFor(() => expect(result.current.status).toBe('ready'))
  result.current.guard.request(LEAVE_BACK)
  rerender()
  await waitFor(() => expect(result.current.guard.open).toBe(true))
  await result.current.guard.leave()
  await waitFor(() => expect(where).toBe('/su-kien/ev-1/dat-ve?suat=s1'))
  expect(navType).toBe('REPLACE')
  expect(deleted).toBe(1)
})

test('time is up but the order was paid a moment ago → "Vé của tôi", no release and no expiry message', async () => {
  serve({ hold: () => ({ hold: hold(0) }), extra: { '/orders': { orders: [{ id: 'TNHOLD0001', status: 'paid' }] } } })
  renderHook(() => useCheckout('TNHOLD0001'), { wrapper })
  await waitFor(() => expect(where).toBe('/ve-cua-toi'))
  expect(deleted).toBe(0)
})

test('backTo: the browser Back button goes to that step of the flow, with no dialog and the order kept', async () => {
  serve({ hold: () => ({ hold: hold(10 * 60_000) }) })
  const { result } = renderHook(() => useCheckout('TNHOLD0001', { backTo: '/dat-ve/TNHOLD0001/buoc-truoc' }), { wrapper })
  await waitFor(() => expect(result.current.status).toBe('ready'))
  act(() => {
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await waitFor(() => expect(where).toBe('/dat-ve/TNHOLD0001/buoc-truoc'))
  expect(result.current.guard.open).toBe(false)
  expect(deleted).toBe(0)
})
