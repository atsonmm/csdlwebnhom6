import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import ChatWidget from './ChatWidget'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const EVENT = { slug: 'ba-giong-ca', title: 'Live Show: Ba Giọng Ca', city: 'Lâm Đồng', start: '2027-01-16T19:30:00+07:00', minPrice: 800000 }
const show = () => render(<MemoryRouter><ChatWidget /></MemoryRouter>)
const robot = () => screen.getByRole('button', { name: /^Mở trợ lý TicketNow/ })
const box = () => document.querySelector('.chat-fab')
const face = () => document.querySelector('[data-face]').dataset.face

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  api.mockReset()
  window.innerWidth = 1000
  window.innerHeight = 800
})
afterEach(() => vi.restoreAllMocks())

/** Kéo robot rồi thả ở chỗ có khung bao `to` */
function dragTo(el, to) {
  fireEvent.pointerDown(el, { pointerId: 1, clientX: 900, clientY: 700 })
  fireEvent.pointerMove(el, { pointerId: 1, clientX: 500, clientY: 400 })
  vi.spyOn(box(), 'getBoundingClientRect').mockReturnValue({ width: 84, height: 84, ...to })
  fireEvent.pointerUp(el, { pointerId: 1, clientX: 500, clientY: 400 })
  fireEvent.click(el) // trình duyệt luôn bắn click sau khi thả
}

test('dropped left of the middle it goes to the left edge, keeps its height, does not open, and is remembered', async () => {
  const { unmount } = show()
  dragTo(robot(), { left: 300, right: 384, bottom: 500 })
  expect(box()).toHaveAttribute('data-side', 'left')
  expect(box().style.getPropertyValue('--chat-bottom')).toBe('300px')
  expect(box().style.translate).toBe('')
  expect(screen.queryByRole('region')).not.toBeInTheDocument()
  unmount()
  show()
  expect(box()).toHaveAttribute('data-side', 'left')
  await act(() => new Promise((r) => setTimeout(r, 5)))
  await userEvent.click(robot()) // bấm thường vẫn mở
  expect(screen.getByRole('region', { name: 'Trợ lý TicketNow' })).toBeInTheDocument()
})

test('dropped right of the middle it goes to the right edge; a tiny nudge is still a click', async () => {
  show()
  dragTo(robot(), { left: 480, right: 564, bottom: 400 })
  expect(box()).toHaveAttribute('data-side', 'right')
  await act(() => new Promise((r) => setTimeout(r, 5)))
  fireEvent.pointerDown(robot(), { pointerId: 2, clientX: 900, clientY: 700 })
  fireEvent.pointerMove(robot(), { pointerId: 2, clientX: 902, clientY: 701 })
  fireEvent.pointerUp(robot(), { pointerId: 2, clientX: 902, clientY: 701 })
  fireEvent.click(robot())
  expect(screen.getByRole('region')).toBeInTheDocument()
})

test('arrow keys move it too; a broken saved place falls back to the right', () => {
  localStorage.setItem('ticketnow-chat-cho-dung', '{"side":"top"}')
  show()
  expect(box()).toHaveAttribute('data-side', 'right')
  fireEvent.keyDown(robot(), { key: 'ArrowLeft' })
  expect(box()).toHaveAttribute('data-side', 'left')
  fireEvent.keyDown(robot(), { key: 'ArrowUp' })
  expect(box().style.getPropertyValue('--chat-bottom')).toBe('72px')
})

test('a reply shows its event card and source; quick buttons ask for you', async () => {
  api.mockResolvedValue({ reply: 'Có Live Show: Ba Giọng Ca.', mode: 'ai', tools: ['search_events'], events: [EVENT] })
  show()
  await userEvent.click(robot())
  await userEvent.click(screen.getByRole('button', { name: 'Tìm sự kiện' }))
  expect(api).toHaveBeenCalledWith('/chatbot', { method: 'POST', body: { message: 'Có sự kiện nào hay?', history: [] } })
  expect(await screen.findByRole('link', { name: 'Lấy vé' })).toHaveAttribute('href', '/su-kien/ba-giong-ca#ve')
  expect(screen.getByText(/Lâm Đồng · Từ 800K/)).toBeInTheDocument()
  expect(screen.getByText(/Nguồn: Danh sách sự kiện · Trợ lý AI/)).toBeInTheDocument()
})

test('closing while it answers: thinking face, then a badge that clears on opening', async () => {
  let answer
  api.mockReturnValue(new Promise((r) => { answer = r }))
  show()
  await userEvent.click(robot())
  await waitFor(() => expect(screen.getByRole('region')).toHaveFocus()) // khung chat nhận con trỏ rồi mới gõ, kẻo máy chậm bị cướp con trỏ giữa chừng
  await userEvent.type(screen.getByRole('textbox'), 'chào{Enter}')
  await userEvent.keyboard('{Escape}')
  expect(face()).toBe('thinking')
  await act(async () => answer({ reply: 'Chào bạn', mode: 'offline', tools: [] }))
  expect(face()).toBe('surprised')
  expect(robot()).toHaveAccessibleName('Mở trợ lý TicketNow, 1 tin mới')
  await userEvent.click(robot())
  expect(screen.getByText('Chào bạn')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Đóng khung chat' }))
  expect(robot()).toHaveAccessibleName('Mở trợ lý TicketNow')
  await waitFor(() => expect(robot()).toHaveFocus())
})

test('a quick flick lands where the pointer was released, not at the last move seen', () => {
  show()
  const rect = () => {
    const [x = 0, y = 0] = (box().style.translate || '').split(' ').map(parseFloat)
    return { width: 84, height: 84, left: 890 + x, right: 974 + x, bottom: 776 + y }
  }
  vi.spyOn(box(), 'getBoundingClientRect').mockImplementation(rect)
  fireEvent.pointerDown(robot(), { pointerId: 1, clientX: 932, clientY: 734 })
  fireEvent.pointerMove(robot(), { pointerId: 1, clientX: 700, clientY: 600 })
  fireEvent.pointerUp(robot(), { pointerId: 1, clientX: 200, clientY: 434 })
  expect(box()).toHaveAttribute('data-side', 'left')
  expect(box().style.getPropertyValue('--chat-bottom')).toBe('324px')
})
