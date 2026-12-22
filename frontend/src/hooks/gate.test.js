import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/services/api'
import { useGateFeedback } from './useGateFeedback'
import { useGateScan } from './useGateScan'
import { useOnline } from './useOnline'
import { useWakeLock } from './useWakeLock'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const TICKET = { code: 'K7QF-29XM', tierName: 'VIP', seat: null, buyerName: 'Lê Thu Hà', orderId: 'TNP1', eventTitle: 'Đêm Nhạc' }
const ok = (code = 'K7QF-29XM') => ({ result: 'checked-in', ticket: { ...TICKET, code }, showToday: true, progress: { checkedIn: 1, total: 10 } })

beforeEach(() => {
  vi.useFakeTimers()
  api.mockReset()
  localStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  delete navigator.vibrate
  delete navigator.wakeLock
})

describe('useGateScan', () => {
  it('cùng một mã trong 3 giây chỉ gửi một lần; sau 3,1 giây gửi lại được', async () => {
    api.mockResolvedValue(ok())
    const { result } = renderHook(() => useGateScan())
    await act(async () => { await result.current.scan('K7QF-29XM') })
    await act(async () => { vi.advanceTimersByTime(1000); await result.current.scan(' k7qf-29xm ') })
    expect(api).toHaveBeenCalledTimes(1)
    await act(async () => { vi.advanceTimersByTime(2200); await result.current.scan('K7QF-29XM') })
    expect(api).toHaveBeenCalledTimes(2)
  })

  it('hai mã khác nhau trong 1 giây: cả hai được gửi; nhập tay không bị chặn bởi cửa sổ trùng', async () => {
    api.mockImplementation(async (_p, o) => ok(o.body.code))
    const { result } = renderHook(() => useGateScan())
    await act(async () => { await result.current.scan('AAAA-1111') })
    await act(async () => { await result.current.scan('BBBB-2222') })
    expect(api).toHaveBeenCalledTimes(2)
    await act(async () => { await result.current.scan('BBBB-2222', { manual: true }) })
    expect(api).toHaveBeenCalledTimes(3)
  })

  it('mã đang chờ máy chủ thì bỏ qua mã quét trùng', async () => {
    let release
    api.mockImplementation(() => new Promise((r) => { release = () => r(ok()) }))
    const { result } = renderHook(() => useGateScan())
    let p
    act(() => { p = result.current.scan('K7QF-29XM') })
    await act(async () => { await result.current.scan('K7QF-29XM', { manual: true }) })
    expect(api).toHaveBeenCalledTimes(1)
    await act(async () => { release(); await p })
    expect(result.current.last.kind).toBe('checked-in')
    expect(result.current.progress).toEqual({ checkedIn: 1, total: 10 })
  })

  it('lỗi API → kết quả error có message; giữ tối đa 10 lượt gần nhất', async () => {
    api.mockRejectedValueOnce(new Error('Không tìm thấy vé'))
    const { result } = renderHook(() => useGateScan({ dedupeMs: 0 }))
    await act(async () => { await result.current.scan('XXXX-0000') })
    expect(result.current.last).toMatchObject({ kind: 'error', message: 'Không tìm thấy vé' })
    api.mockResolvedValue(ok())
    for (let i = 0; i < 12; i++) await act(async () => { await result.current.scan(`C${i}`, { manual: true }) })
    expect(result.current.history).toHaveLength(10)
    act(() => result.current.dismiss())
    expect(result.current.last).toBeNull()
  })
})

describe('useGateFeedback', () => {
  it('rung theo từng loại kết quả', () => {
    navigator.vibrate = vi.fn()
    const { result } = renderHook(() => useGateFeedback())
    act(() => result.current.play('checked-in'))
    act(() => result.current.play('already'))
    act(() => result.current.play('error'))
    expect(navigator.vibrate.mock.calls.map((c) => c[0])).toEqual([[80], [120, 80, 120], [200, 80, 200, 80, 200]])
  })

  it('tắt thì không rung, không phát âm; lựa chọn được lưu', () => {
    navigator.vibrate = vi.fn()
    const Ctx = vi.fn()
    window.AudioContext = Ctx
    const { result } = renderHook(() => useGateFeedback())
    act(() => result.current.setEnabled(false))
    act(() => result.current.play('error'))
    expect(navigator.vibrate).not.toHaveBeenCalled()
    expect(Ctx).not.toHaveBeenCalled()
    expect(localStorage.getItem('gate.feedback')).toBe('off')
    expect(renderHook(() => useGateFeedback()).result.current.enabled).toBe(false)
    delete window.AudioContext
  })
})

describe('useWakeLock', () => {
  it('xin khoá màn hình một lần và nhả khi dừng', async () => {
    const release = vi.fn().mockResolvedValue()
    navigator.wakeLock = { request: vi.fn().mockResolvedValue({ release, addEventListener: vi.fn() }) }
    const { result, unmount } = renderHook(() => useWakeLock(true))
    await act(async () => { await Promise.resolve() })
    expect(navigator.wakeLock.request).toHaveBeenCalledTimes(1)
    expect(navigator.wakeLock.request).toHaveBeenCalledWith('screen')
    expect(result.current.held).toBe(true)
    unmount()
    expect(release).toHaveBeenCalled()
  })

  it('không hỗ trợ hoặc bị từ chối: không ném lỗi', async () => {
    const a = renderHook(() => useWakeLock(true))
    expect(a.result.current).toEqual({ supported: false, held: false })
    navigator.wakeLock = { request: vi.fn().mockRejectedValue(new Error('NotAllowedError')) }
    const b = renderHook(() => useWakeLock(true))
    await act(async () => { await Promise.resolve() })
    expect(b.result.current.held).toBe(false)
  })
})

describe('useOnline', () => {
  it('đổi theo sự kiện offline / online', () => {
    const { result } = renderHook(() => useOnline())
    expect(result.current).toBe(true)
    act(() => { window.dispatchEvent(new Event('offline')) })
    expect(result.current).toBe(false)
    act(() => { window.dispatchEvent(new Event('online')) })
    expect(result.current).toBe(true)
  })
})