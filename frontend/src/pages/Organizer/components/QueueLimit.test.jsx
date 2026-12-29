import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { ToastProvider } from '@/components/common/Toast'
import QueueLimit from './QueueLimit'

vi.mock('@/services/api', () => ({ api: vi.fn() }))
let state

beforeEach(() => {
  state = { limit: 50, active: 48, waiting: 120 }
  api.mockReset()
  api.mockImplementation(async (_p, o) => (o?.method === 'PUT' ? (state = { ...state, ...o.body }) : state))
})
afterEach(() => vi.useRealTimers())

const open = async () => {
  render(<ToastProvider><QueueLimit eventId={7} /></ToastProvider>)
  return screen.findByRole('spinbutton', { name: 'Số người mua cùng lúc' })
}
const save = () => userEvent.click(screen.getByRole('button', { name: 'Lưu' }))

test('shows the numbers and saves a new limit', async () => {
  const box = await open()
  expect(box).toHaveValue(50)
  expect(screen.getByText('Đang mua: 48 · Đang chờ: 120')).toBeInTheDocument()
  await userEvent.clear(box)
  await userEvent.type(box, '2')
  await save()
  expect(api).toHaveBeenLastCalledWith('/organizer/events/7/queue', { method: 'PUT', body: { limit: 2 } })
  expect(await screen.findByText('Đã lưu')).toBeInTheDocument()
})

test.each(['0', '1001', ''])('"%s" is refused before calling the API', async (v) => {
  const box = await open()
  await userEvent.clear(box)
  if (v) await userEvent.type(box, v)
  await save()
  expect(screen.getByRole('alert')).toHaveTextContent('Từ 1 đến 1000')
  expect(api.mock.calls.filter(([, o]) => o?.method === 'PUT')).toHaveLength(0)
})

test('a failed save keeps what was typed', async () => {
  const box = await open()
  await userEvent.clear(box)
  await userEvent.type(box, '9')
  api.mockRejectedValueOnce(new Error('Mất mạng'))
  await save()
  expect(await screen.findByRole('alert')).toHaveTextContent('Mất mạng')
  expect(box).toHaveValue(9)
})

test('numbers refresh every 15 seconds without touching what is being typed', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const box = await open()
  await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).type(box, '0')
  state = { limit: 50, active: 50, waiting: 7 }
  await act(() => vi.advanceTimersByTimeAsync(15000))
  expect(await screen.findByText('Đang mua: 50 · Đang chờ: 7')).toBeInTheDocument()
  expect(box).toHaveValue(500)
})
