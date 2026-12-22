import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { useCheckoutHold } from './useCheckoutHold'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const HOLD = { id: 'TNABC12345', status: 'pending', expiresAt: '2026-11-11T17:15:00+07:00', serverNow: '2026-11-11T17:00:00+07:00', answers: {} }
const failure = (message, status) => Object.assign(new Error(message), { status })

beforeEach(() => {
  api.mockReset() // ngoặc nhọn: beforeEach coi giá trị trả về là hàm dọn dẹp, không được trả mock
})

test('loads the hold of the order id and reads it from GET /orders/{id}/hold', async () => {
  api.mockResolvedValue({ hold: HOLD })
  const { result } = renderHook(() => useCheckoutHold('TNABC12345'))
  expect(result.current.status).toBe('loading')
  await waitFor(() => expect(result.current.status).toBe('ready'))
  expect(result.current.hold).toEqual(HOLD)
  expect(api).toHaveBeenCalledWith('/orders/TNABC12345/hold')
})

test('410 → expired (the page sends the buyer back to pick tickets)', async () => {
  api.mockImplementation(() => Promise.reject(failure('Đơn giữ chỗ đã hết hạn', 410)))
  const { result } = renderHook(() => useCheckoutHold('TNABC12345'))
  await waitFor(() => expect(result.current.status).toBe('expired'))
  expect(result.current.hold).toBeNull()
})

test('other failures → error with the server message', async () => {
  api.mockImplementation(() => Promise.reject(failure('Không tìm thấy đơn giữ chỗ', 404)))
  const { result } = renderHook(() => useCheckoutHold('TNABC12345'))
  await waitFor(() => expect(result.current.status).toBe('error'))
  expect(result.current.error).toBe('Không tìm thấy đơn giữ chỗ')
})

test('setHold replaces the hold (after saving answers) without another request', async () => {
  api.mockResolvedValue({ hold: HOLD })
  const { result } = renderHook(() => useCheckoutHold('TNABC12345'))
  await waitFor(() => expect(result.current.status).toBe('ready'))
  act(() => result.current.setHold({ ...HOLD, answers: { terms: 'true' } }))
  expect(result.current.hold.answers).toEqual({ terms: 'true' })
  expect(api).toHaveBeenCalledTimes(1)
})
