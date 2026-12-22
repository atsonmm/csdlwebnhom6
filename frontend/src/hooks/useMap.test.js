import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { forgetMap, resetMapCache, useMap } from './useMap'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

beforeEach(() => {
  resetMapCache()
  api.mockReset()
})

test('forgetMap → every mounted useMap of that id reloads (saved map shows without F5)', async () => {
  api.mockResolvedValueOnce({ id: 'btc7-1', name: 'Cũ' }).mockResolvedValueOnce({ id: 'btc7-1', name: 'Mới' })
  const { result } = renderHook(() => useMap('btc7-1'))
  await waitFor(() => expect(result.current.map?.name).toBe('Cũ'))
  act(() => forgetMap('btc7-1'))
  await waitFor(() => expect(result.current.map?.name).toBe('Mới'))
  expect(api).toHaveBeenCalledTimes(2)
  act(() => forgetMap('btc7-other')) // sơ đồ khác: không tải lại
  expect(api).toHaveBeenCalledTimes(2)
})
