import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { resetEventImageCache, useEventImage } from './useEventImage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

beforeEach(() => {
  resetEventImageCache()
  api.mockReset()
})

test('ticket image: the poster wins over intro images and banner', async () => {
  api.mockResolvedValue({ posterUrl: '/api/uploads/poster.jpg', introImages: ['/api/uploads/intro1.jpg'], bannerUrl: '/api/uploads/banner.jpg' })
  const { result } = renderHook(() => useEventImage('su-kien-a'))
  await waitFor(() => expect(result.current).toBe('/api/uploads/poster.jpg'))
})

test('falls back to the first intro image, then banner, then null (also when the request fails)', async () => {
  api.mockResolvedValueOnce({ posterUrl: null, introImages: ['/api/uploads/intro1.jpg', '/api/uploads/intro2.jpg'], bannerUrl: '/api/uploads/banner.jpg' })
  const a = renderHook(() => useEventImage('su-kien-b'))
  await waitFor(() => expect(a.result.current).toBe('/api/uploads/intro1.jpg'))

  api.mockResolvedValueOnce({ posterUrl: null, introImages: [], bannerUrl: '/api/uploads/banner.jpg' })
  const b = renderHook(() => useEventImage('su-kien-c'))
  await waitFor(() => expect(b.result.current).toBe('/api/uploads/banner.jpg'))

  api.mockRejectedValueOnce(new Error('boom'))
  const c = renderHook(() => useEventImage('su-kien-d'))
  await waitFor(() => expect(api).toHaveBeenCalledTimes(3))
  expect(c.result.current).toBeNull()
})
test('one request per slug (cached)', async () => {
  api.mockResolvedValue({ posterUrl: '/api/uploads/x.jpg' })
  const a = renderHook(() => useEventImage('su-kien-e'))
  const b = renderHook(() => useEventImage('su-kien-e'))
  await waitFor(() => expect(a.result.current).toBe('/api/uploads/x.jpg'))
  await waitFor(() => expect(b.result.current).toBe('/api/uploads/x.jpg'))
  expect(api).toHaveBeenCalledTimes(1)
})