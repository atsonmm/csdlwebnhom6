import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { api } from './api'

const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers })
const busy = () => reply(429, { error: 'Bạn thao tác quá nhanh' }, { 'Retry-After': '2' })

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('GET gặp lúc máy chủ đông: chờ theo Retry-After rồi tự hỏi lại một lần', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(busy()).mockResolvedValueOnce(reply(200, { ok: 1 }))
  vi.stubGlobal('fetch', fetch)
  const done = api('/home')
  await vi.advanceTimersByTimeAsync(1900)
  expect(fetch).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1200)
  expect(await done).toEqual({ ok: 1 })
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('vẫn đông sau lần thử lại thì báo lỗi, không lặp mãi', async () => {
  const fetch = vi.fn(async () => busy())
  vi.stubGlobal('fetch', fetch)
  const done = expect(api('/home')).rejects.toMatchObject({ status: 429, message: 'Bạn thao tác quá nhanh' })
  await vi.advanceTimersByTimeAsync(10000)
  await done
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('lệnh ghi không bao giờ tự gửi lại', async () => {
  const fetch = vi.fn(async () => busy())
  vi.stubGlobal('fetch', fetch)
  await expect(api('/orders/hold', { method: 'POST', body: {} })).rejects.toMatchObject({ status: 429 })
  expect(fetch).toHaveBeenCalledTimes(1)
})
