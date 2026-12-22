import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import GateView from './GateView'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

let camera = null
vi.mock('./QrScanner', () => ({
  default: (props) => {
    camera = props
    return <div data-testid="camera" />
  },
}))

const TICKET = {
  code: 'K7QF-29XM', orderId: 'TNP9A4A8DA', eventId: 42, eventTitle: 'Đêm Nhạc Đang Bán', showId: '20261230-1930',
  startsAt: '2026-12-30T19:30:00+07:00', tierName: 'VIP', seat: 'Hàng B · Ghế 12', buyerName: 'Lê Thu Hà',
  checkedInAt: '2026-11-08T19:05:00+07:00',
}
const ok = (over = {}) => ({ result: 'checked-in', ticket: TICKET, showToday: true, progress: { checkedIn: 41, total: 120 }, ...over })
let reply
let posted

function err(message, status) {
  const e = new Error(message)
  e.status = status
  return e
}

beforeEach(() => {
  // màn hình máy tính (≥ 1024px): bố cục hai cột; dưới 1024px GateView chuyển sang màn hình soát vé toàn màn hình (xem GateViewMobile.test)
  window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })
  camera = null
  posted = []
  reply = () => ok()
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/organizer/checkin': (path, opts) => {
      posted.push(opts.body)
      return reply(opts.body)
    },
  }))
})

const box = () => screen.getByRole('textbox', { name: 'Mã vé' })
async function scan(code) {
  await userEvent.clear(box())
  await userEvent.type(box(), `${code}{Enter}`)
}

test('typing a code + Enter posts it; valid ticket shows green card with tier, seat and progress', async () => {
  renderPage(<GateView />)
  await scan('k7qf29xm')
  expect(posted).toEqual([{ code: 'k7qf29xm' }])
  const card = await screen.findByRole('status')
  expect(card).toHaveTextContent('HỢP LỆ')
  expect(card).toHaveTextContent('VIP')
  expect(card).toHaveTextContent('Hàng B · Ghế 12')
  expect(card).toHaveTextContent('Lê Thu Hà')
  expect(screen.getByText('41/120 vé đã soát')).toBeInTheDocument()
})

test('already scanned → yellow card with the first check-in time', async () => {
  reply = () => ok({ result: 'already' })
  renderPage(<GateView />)
  await scan('K7QF-29XM')
  expect(await screen.findByRole('status')).toHaveTextContent('ĐÃ SOÁT LÚC 19:05')
})

test('API errors → red card with the message', async () => {
  reply = () => {
    throw err('Vé thuộc đơn đã hoàn tiền hoặc đã huỷ', 409)
  }
  renderPage(<GateView />)
  await scan('K7QF-29XM')
  const card = await screen.findByRole('status')
  expect(card).toHaveTextContent('KHÔNG HỢP LỆ')
  expect(card).toHaveTextContent('Vé thuộc đơn đã hoàn tiền hoặc đã huỷ')
})

test('ticket for another day → warning, not blocked', async () => {
  reply = () => ok({ showToday: false })
  renderPage(<GateView />)
  await scan('K7QF-29XM')
  const card = await screen.findByRole('status')
  expect(card).toHaveTextContent('HỢP LỆ')
  expect(card).toHaveTextContent('Vé không phải suất hôm nay')
})

test('history keeps the last 10 scans of the session; input refocused', async () => {
  let n = 0
  reply = () => ok({ ticket: { ...TICKET, code: `AAAA-${String(++n).padStart(4, '0')}` } })
  renderPage(<GateView />)
  for (let i = 0; i < 12; i++) await scan(`AAAA${String(i).padStart(4, '0')}`)
  const list = screen.getByRole('list', { name: 'Lượt soát gần đây' })
  await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(10))
  expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('AAAA-0012')
  expect(box()).toHaveFocus()
  expect(box()).toHaveValue('')
})

test('camera: scanned code is posted; the same code is ignored while the request is pending', async () => {
  let release
  reply = () => new Promise((r) => (release = () => r(ok())))
  renderPage(<GateView />)
  await userEvent.click(screen.getByRole('button', { name: 'Bật camera' }))
  expect(screen.getByTestId('camera')).toBeInTheDocument()
  act(() => {
    camera.onCode('K7QF-29XM')
  })
  act(() => {
    camera.onCode('k7qf-29xm') // cùng mã, khác cách viết
  })
  expect(posted).toHaveLength(1)
  await act(async () => release())
  expect(await screen.findByRole('status')).toHaveTextContent('HỢP LỆ')
  await userEvent.click(screen.getByRole('button', { name: 'Tắt camera' }))
  expect(screen.queryByTestId('camera')).toBeNull()
})
