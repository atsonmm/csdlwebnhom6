import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { useEventDetail } from '@/hooks/useEventDetail'
import { useOrganizerData } from '@/hooks/useOrganizerData'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { FILTERS, STATUS, countByFilter, filterEvents, normalizeLoc, stamp } from './dashboard'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const ME = fixture('org-me')
const ended = { ...ME.events[0], id: 999, phase: 'ended', title: 'Đã diễn xong' }
const ALL = [...ME.events, ended]

describe('filters', () => {
  test('six tabs in order', () => {
    expect(FILTERS.map((f) => f.label)).toEqual(['Tất cả', 'Đang bán', 'Sắp mở bán', 'Chờ duyệt', 'Đã diễn', 'Đã huỷ'])
  })

  test('each tab keeps the right phases ("Chờ duyệt" includes rejected)', () => {
    const titles = (loc) => filterEvents(ALL, loc).map((e) => e.phase)
    expect(titles('tat-ca')).toHaveLength(ALL.length)
    expect(titles('dang-ban')).toEqual(['on-sale'])
    expect(titles('sap-mo-ban')).toEqual(['upcoming-sale'])
    expect(titles('cho-duyet').sort()).toEqual(['pending', 'rejected'])
    expect(titles('da-dien')).toEqual(['ended'])
  })

  test('counts per tab; empty list → all zero', () => {
    expect(countByFilter(ALL)).toEqual({ 'tat-ca': 5, 'dang-ban': 1, 'sap-mo-ban': 1, 'cho-duyet': 2, 'da-dien': 1, 'da-huy': 0 })
    expect(countByFilter([])).toEqual({ 'tat-ca': 0, 'dang-ban': 0, 'sap-mo-ban': 0, 'cho-duyet': 0, 'da-dien': 0, 'da-huy': 0 })
  })

  test('unknown ?loc= falls back to "tat-ca"', () => {
    expect(normalizeLoc('linh-tinh')).toBe('tat-ca')
    expect(normalizeLoc(null)).toBe('tat-ca')
    expect(filterEvents(ALL, 'linh-tinh')).toHaveLength(ALL.length)
  })

  test('stamp: "Sắp mở bán · dd/MM HH:mm" for upcoming-sale, plain labels otherwise', () => {
    const up = ME.events.find((e) => e.phase === 'upcoming-sale')
    expect(stamp(up)).toMatch(/^Sắp mở bán · \d{2}\/\d{2} 10:00$/)
    expect(stamp(ME.events.find((e) => e.phase === 'on-sale'))).toBe('Đang bán')
    expect(stamp(ME.events.find((e) => e.phase === 'pending'))).toBe('Chờ duyệt')
    expect(stamp(ME.events.find((e) => e.phase === 'rejected'))).toBe('Bị trả lại')
    expect(stamp(ended)).toBe('Đã diễn')
  })
})

describe('useOrganizerData', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    api.mockReset()
    api.mockImplementation(async (path) => (path === '/organizer/me' ? ME : fixture('org-stats')))
  })
  afterEach(() => vi.useRealTimers())

  test('loads /organizer/me and /organizer/stats together, refreshes every 15 s, stops on unmount', async () => {
    const { result, unmount } = renderHook(() => useOrganizerData())
    await waitFor(() => expect(result.current.data).not.toBeNull())
    expect(result.current.stats.days).toHaveLength(7)
    expect(api.mock.calls.map((c) => c[0]).sort()).toEqual(['/organizer/me', '/organizer/stats?days=7'])
    await act(async () => vi.advanceTimersByTimeAsync(15000))
    expect(api).toHaveBeenCalledTimes(4)
    unmount()
    await act(async () => vi.advanceTimersByTimeAsync(30000))
    expect(api).toHaveBeenCalledTimes(4)
  })

  test('error → message, data stays', async () => {
    api.mockRejectedValue(new Error('Không kết nối được máy chủ.'))
    const { result } = renderHook(() => useOrganizerData())
    await waitFor(() => expect(result.current.error).toBe('Không kết nối được máy chủ.'))
  })
})

describe('useEventDetail', () => {
  beforeEach(() => {
    api.mockReset()
    api.mockResolvedValue(fixture('org-event-detail'))
  })

  test('no id → no request', () => {
    const { result } = renderHook(() => useEventDetail(null))
    expect(result.current.detail).toBeNull()
    expect(api).not.toHaveBeenCalled()
  })

  test('loads once per id (cached when reopened)', async () => {
    const { result, rerender } = renderHook(({ id }) => useEventDetail(id), { initialProps: { id: 42 } })
    await waitFor(() => expect(result.current.detail).not.toBeNull())
    expect(api).toHaveBeenCalledWith('/organizer/events/42')
    rerender({ id: null })
    rerender({ id: 42 })
    expect(result.current.detail.money.net).toBe(fixture('org-event-detail').money.net)
    expect(api).toHaveBeenCalledTimes(1)
  })
})

describe('phase closed (suất đã bắt đầu)', () => {
  const closed = { ...ME.events[0], id: 998, phase: 'closed', title: 'Đang diễn' }
  test('stamp "Đang diễn"', () => {
    expect(stamp(closed)).toBe('Đang diễn')
  })
  test('not in "Đang bán", included in "Đã diễn"', () => {
    expect(filterEvents([closed], 'dang-ban')).toEqual([])
    expect(filterEvents([closed, ended], 'da-dien').map((e) => e.phase)).toEqual(['closed', 'ended'])
  })
})

describe('phase cancelled (Task D1)', () => {
  const cancelled = { ...ME.events[0], id: 997, phase: 'cancelled', title: 'Đã huỷ' }
  test('"Đã huỷ" tab and stamp', () => {
    expect(filterEvents([cancelled, ended], 'da-huy')).toEqual([cancelled])
    expect(filterEvents([cancelled], 'dang-ban')).toEqual([])
    expect(stamp(cancelled)).toBe('Đã huỷ')
    expect(STATUS.cancelled.tone).toBe('muted')
  })
})
