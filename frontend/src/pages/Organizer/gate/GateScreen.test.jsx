import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import GateScreen from './GateScreen'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

let camera = null
vi.mock('../components/GateCamera', () => ({
  default: (props) => {
    camera = props
    return <div data-testid="camera" data-paused={String(Boolean(props.paused))} />
  },
}))

const TICKET = {
  code: 'K7QF-29XM', orderId: 'TNP9A4A8DA', eventId: 42, eventTitle: 'Đêm Nhạc Đang Bán', showId: '20261230-1930',
  startsAt: '2026-12-30T19:30:00+07:00', tierName: 'VIP', seat: 'Hàng B · Ghế 12', buyerName: 'Lê Thu Hà', checkedInAt: '2026-11-08T19:05:00+07:00',
}
const ok = (over = {}) => ({ result: 'checked-in', ticket: TICKET, showToday: true, progress: { checkedIn: 41, total: 120 }, ...over })
let reply
let posted
let feedReply

const open = () => renderPage(<GateScreen />, { path: '/', route: '/' })

function setOnline(value) {
  Object.defineProperty(navigator, 'onLine', { value, configurable: true })
}

beforeEach(() => {
  camera = null
  posted = []
  reply = () => ok()
  feedReply = { items: [], shows: [] }
  localStorage.clear()
  navigator.vibrate = vi.fn()
  api.mockReset()
  api.mockImplementation(
    fakeApi({
      '/auth/me': { user: { id: 7, name: 'BTC', role: 'organizer' } },
      '/orders': { orders: [] },
      '/organizer/checkins*': () => feedReply,
      '/organizer/checkin': (path, opts) => {
        posted.push(opts.body.code)
        const r = reply(opts.body.code)
        if (r instanceof Error) throw r
        return r
      },
    }),
  )
})
afterEach(() => {
  vi.useRealTimers()
  delete navigator.vibrate
  setOnline(true)
})

test('opens straight into scanning: camera is mounted, no text field is focused, no keyboard pops up', () => {
  open()
  expect(screen.getByTestId('camera')).toBeInTheDocument()
  expect(document.activeElement).toBe(document.body)
  expect(screen.queryByRole('textbox')).toBeNull()
})

test('valid ticket: big green "HỢP LỆ" with tier + seat, one short vibration, progress in the header', async () => {
  open()
  await act(async () => { camera.onCode('K7QF-29XM') })
  const sheet = await screen.findByRole('status')
  expect(sheet).toHaveTextContent('HỢP LỆ')
  expect(sheet).toHaveTextContent('VIP · Hàng B · Ghế 12')
  expect(sheet).toHaveTextContent('Lê Thu Hà · đơn TNP9A4A8DA')
  expect(sheet.className).toMatch(/bg-ok/)
  expect(navigator.vibrate).toHaveBeenCalledWith([80])
  expect(screen.getByText('41/120 vé đã soát')).toBeInTheDocument()
  expect(screen.getByRole('progressbar', { name: 'Tiến độ soát vé' })).toHaveAttribute('aria-valuenow', '41')
})

test('green result disappears by itself after 2.5 s so the next ticket can be scanned', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  open()
  await act(async () => { camera.onCode('K7QF-29XM') })
  expect(screen.getByRole('status')).toBeInTheDocument()
  act(() => { vi.advanceTimersByTime(2400) })
  expect(screen.getByRole('status')).toBeInTheDocument()
  act(() => { vi.advanceTimersByTime(200) })
  expect(screen.queryByRole('status')).toBeNull()
})

test('already scanned: amber alert with the first check-in time, stays until tapped, camera paused meanwhile', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  reply = () => ok({ result: 'already' })
  open()
  await act(async () => { camera.onCode('K7QF-29XM') })
  const alert = screen.getByRole('alert')
  expect(alert).toHaveTextContent(/ĐÃ SOÁT LÚC \d{2}:\d{2}/)
  expect(alert.className).toMatch(/bg-\[#a87400\]/)
  expect(navigator.vibrate).toHaveBeenCalledWith([120, 80, 120])
  expect(screen.getByTestId('camera')).toHaveAttribute('data-paused', 'true')
  act(() => { vi.advanceTimersByTime(8000) })
  expect(screen.getByRole('alert')).toBeInTheDocument()
  fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Quét tiếp' }))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByTestId('camera')).toHaveAttribute('data-paused', 'false')
})

test('API error: red "KHÔNG HỢP LỆ" with the server message and three long vibrations', async () => {
  reply = () => Object.assign(new Error('Không tìm thấy vé'), { status: 404 })
  open()
  await act(async () => { camera.onCode('XXXX-0000') })
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('KHÔNG HỢP LỆ')
  expect(alert).toHaveTextContent('Không tìm thấy vé')
  expect(alert.className).toMatch(/bg-danger/)
  expect(navigator.vibrate).toHaveBeenCalledWith([200, 80, 200, 80, 200])
})

test('the same code seen twice by the camera within a second is posted once; a different code is posted too', async () => {
  open()
  await act(async () => { camera.onCode('K7QF-29XM') })
  await act(async () => { camera.onCode('k7qf-29xm') })
  await act(async () => { camera.onCode('BBBB-2222') })
  expect(posted).toEqual(['K7QF-29XM', 'BBBB-2222'])
})

test('"Nhập mã" opens a bottom sheet with a phone-friendly field; Enter posts the code and closes it', async () => {
  open()
  await userEvent.click(screen.getByRole('button', { name: /Nhập mã/ }))
  const dialog = screen.getByRole('dialog', { name: 'Nhập mã vé' })
  const field = within(dialog).getByLabelText('Mã vé')
  expect(field).toHaveAttribute('inputmode', 'text')
  expect(field).toHaveAttribute('autocapitalize', 'characters')
  expect(field).toHaveAttribute('enterkeyhint', 'go')
  expect(screen.getByTestId('camera')).toHaveAttribute('data-paused', 'true')
  await userEvent.type(field, 'k7qf-29xm{Enter}')
  await waitFor(() => expect(posted).toEqual(['k7qf-29xm']))
  expect(screen.queryByRole('dialog', { name: 'Nhập mã vé' })).toBeNull()
})

test('offline: red banner and manual entry disabled', () => {
  setOnline(false)
  open()
  expect(screen.getByRole('alert')).toHaveTextContent('Mất kết nối')
  expect(screen.getByRole('button', { name: /Nhập mã/ })).toBeDisabled()
})

test('sound/vibration switch: off is remembered and silences feedback', async () => {
  open()
  await userEvent.click(screen.getByRole('button', { name: 'Tắt âm và rung' }))
  expect(localStorage.getItem('gate.feedback')).toBe('off')
  expect(screen.getByRole('button', { name: 'Bật âm và rung' })).toBeInTheDocument()
  await act(async () => { camera.onCode('K7QF-29XM') })
  await screen.findByRole('status')
  expect(navigator.vibrate).not.toHaveBeenCalled()
})

test('ticket for another day: prominent warning strip', async () => {
  reply = () => ok({ showToday: false })
  open()
  await act(async () => { camera.onCode('K7QF-29XM') })
  expect(await screen.findByText('Vé không phải suất hôm nay')).toBeInTheDocument()
})

test('history sheet lists the scans of this session', async () => {
  open()
  await act(async () => { camera.onCode('K7QF-29XM') })
  await screen.findByRole('status')
  await userEvent.click(screen.getByRole('button', { name: /Lịch sử \(1\)/ }))
  const dialog = screen.getByRole('dialog', { name: 'Lượt soát gần đây' })
  expect(within(dialog).getByText('K7QF-29XM')).toBeInTheDocument()
  expect(within(dialog).getByText(/Hợp lệ · \d{2}:\d{2}/)).toBeInTheDocument()
})

test('opening the screen shows the server progress and the history sheet lists tickets scanned on other devices', async () => {
  feedReply = {
    items: [{ ...TICKET, code: 'ZZZZ-9999', buyerName: 'Khách Khác', checkedInAt: '2026-12-30T19:05:00+07:00' }],
    shows: [{ eventId: 42, eventTitle: 'Đêm Nhạc Đang Bán', showId: '20261230-1930', startsAt: '2026-12-30T19:30:00+07:00', checkedIn: 7, total: 30, lastCheckedInAt: '2026-12-30T19:05:00+07:00' }],
  }
  open()
  expect(await screen.findByText('7/30 vé đã soát')).toBeInTheDocument() // chưa quét vé nào trên máy này
  await userEvent.click(screen.getByRole('button', { name: /Lịch sử \(1\)/ }))
  const dialog = screen.getByRole('dialog', { name: 'Lượt soát gần đây' })
  expect(within(dialog).getByText('ZZZZ-9999')).toBeInTheDocument()
  expect(dialog).toHaveTextContent('Khách Khác')
})