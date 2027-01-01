import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { customerOrder } from '@/test/customerOrder'
import { fakeApi, renderPage } from '@/test/renderApp'
import MyTicketsPage from './MyTicketsPage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const USER = { id: 1, name: 'Khách A', email: 'a@x.vn', phone: '0912345678', role: 'customer' }
let orders

beforeEach(() => {
  orders = [customerOrder()]
  api.mockReset()
  api.mockImplementation(fakeApi({ '/auth/me': { user: USER }, '/orders': () => ({ orders: structuredClone(orders) }) }))
})

const orderCalls = () => api.mock.calls.filter(([p, o]) => p === '/orders' && (!o || !o.method || o.method === 'GET')).length

test('checked-in ticket shows the check-in time', async () => {
  orders = [customerOrder({ tickets: [{ ...customerOrder().tickets[0], checkedInAt: '2026-11-08T19:05:00+07:00' }] })]
  renderPage(<MyTicketsPage />)
  expect(await screen.findByText('Đã check-in lúc 19:05 08/11')).toBeInTheDocument()
})

test('opening the page reloads orders; focusing the tab again reloads too', async () => {
  renderPage(<MyTicketsPage />)
  expect(await screen.findByText('Chưa check-in · hợp lệ')).toBeInTheDocument()
  await waitFor(() => expect(orderCalls()).toBeGreaterThanOrEqual(2)) // provider + mở trang
  const before = orderCalls()
  orders = [customerOrder({ tickets: [{ ...customerOrder().tickets[0], checkedInAt: '2026-11-08T20:10:00+07:00' }] })]
  act(() => {
    window.dispatchEvent(new Event('focus'))
  })
  expect(await screen.findByText('Đã check-in lúc 20:10 08/11')).toBeInTheDocument()
  expect(orderCalls()).toBe(before + 1)
})


/* ---------- Sự kiện online ---------- */
const JOIN = 'https://zoom.us/j/123?pwd=a'
const online = (over = {}) => customerOrder({ isOnline: true, venue: 'Zoom', address: '', joinInfo: JOIN, start: '2099-11-08T19:00:00+07:00', ...over })

test('online ticket has a "Vào tham gia" button instead of the gate wording', async () => {
  orders = [online()]
  renderPage(<MyTicketsPage />)
  const link = await screen.findByRole('link', { name: 'Vào tham gia' })
  expect(link).toHaveAttribute('href', JOIN)
  expect(link).toHaveAttribute('target', '_blank')
  expect(screen.queryByText('Quét mã tại cổng')).toBeNull()
})

test('online ticket without a link shows the instructions; none yet → says so', async () => {
  orders = [online({ joinInfo: 'Link gửi qua email trước 1 giờ' }), online({ id: 'TNONLINE02', joinInfo: null })]
  renderPage(<MyTicketsPage />)
  expect(await screen.findByText('Link gửi qua email trước 1 giờ')).toBeInTheDocument()
  expect(screen.getByText(/Ban tổ chức chưa thêm link tham gia/)).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Vào tham gia' })).toBeNull()
})

test('online ticket listed for resale has no join button', async () => {
  orders = [online({ tickets: [{ ...customerOrder().tickets[0], resale: { status: 'listed', listingId: 'RSL123456789', price: 800000 } }] })]
  renderPage(<MyTicketsPage />)
  await screen.findByRole('link', { name: 'Quản lý tin' })
  expect(screen.queryByRole('link', { name: 'Vào tham gia' })).toBeNull()
})

/* ---------- Task D3: đơn bị hoàn do sự kiện huỷ ---------- */
const refunded = () => customerOrder({
  id: 'TNREFUND01', title: 'Đêm Nhạc Bị Huỷ', status: 'refunded', refundedAt: '2026-11-08T10:00:00+07:00',
  eventStatus: 'cancelled', cancelReason: 'Ca sĩ ốm nặng', cancelledBy: 'organizer', total: 900000,
})

test('refunded order shows under the "Đã huỷ" status with reason, no QR, no event link', async () => {
  orders = [customerOrder(), refunded()]
  renderPage(<MyTicketsPage />)
  await screen.findByText('Đêm Nhạc Đang Bán')
  await userEvent.click(screen.getByRole('button', { name: 'Thành công' }))
  expect(screen.queryByText('Đêm Nhạc Bị Huỷ')).toBeNull() // chỉ còn đơn đã trả
  await userEvent.click(screen.getByRole('button', { name: 'Đã huỷ' }))
  const card = (await screen.findByText('Đêm Nhạc Bị Huỷ')).closest('article')
  expect(card).toHaveTextContent('Sự kiện đã huỷ · Đã hoàn 900.000 ₫')
  expect(card).toHaveTextContent('Ca sĩ ốm nặng')
  expect(within(card).queryByRole('img', { name: /Mã QR/ })).toBeNull()
  expect(within(card).queryByText('K7QF-29XM')).toBeNull()
  expect(within(card).queryByRole('link', { name: 'Đêm Nhạc Bị Huỷ' })).toBeNull()
  expect(screen.queryByText('Đêm Nhạc Đang Bán')).toBeNull()
})


/* ---------- 0016: chợ vé bán lại ---------- */
test('ticket listed for resale hides its QR and links to the seller page', async () => {
  const t = customerOrder().tickets[0]
  orders = [customerOrder({ tickets: [{ ...t, resale: { status: 'listed', listingId: 'RSL123456789', price: 800000 } }] })]
  renderPage(<MyTicketsPage />)
  const card = (await screen.findByText('Đêm Nhạc Đang Bán')).closest('article')
  expect(within(card).queryByRole('img', { name: /Mã QR/ })).toBeNull()
  expect(card).toHaveTextContent('Đang bán lại · RSL123456789')
  expect(within(card).getByRole('link', { name: 'Quản lý tin' })).toHaveAttribute('href', '/ban-lai-ve')
})

test('ticket already resold is void: no QR, shows amount received', async () => {
  const t = customerOrder().tickets[0]
  orders = [customerOrder({ tickets: [{ ...t, transferredAt: '2026-11-10T10:00:00+07:00', resale: { status: 'sold', listingId: 'RSL1', price: 800000 } }] })]
  renderPage(<MyTicketsPage />)
  const card = (await screen.findByText('Đêm Nhạc Đang Bán')).closest('article')
  expect(within(card).queryByRole('img', { name: /Mã QR/ })).toBeNull()
  expect(card).toHaveTextContent('Đã bán lại · nhận 800.000 ₫')
  expect(within(card).queryByText('K7QF-29XM')).toBeNull()
})

test('order bought on the resale market is tagged "Mua lại"', async () => {
  orders = [customerOrder({ kind: 'resale' })]
  renderPage(<MyTicketsPage />)
  const card = (await screen.findByText('Đêm Nhạc Đang Bán')).closest('article')
  expect(card).toHaveTextContent('MUA LẠI')
  expect(within(card).getByRole('img', { name: /Mã QR/ })).toBeInTheDocument()
})

/* ---------- mẫu C: số lượng trên tab + khối ngày ---------- */
test('tabs show their counts and the card has a date block with a QR stub per ticket', async () => {
  orders = [customerOrder(), refunded()]
  renderPage(<MyTicketsPage />)
  await screen.findByText('Đêm Nhạc Đang Bán')
  const tabs = screen.getAllByRole('tab')
  expect(tabs[0]).toHaveTextContent('2') // Sắp diễn ra, mọi trạng thái
  await userEvent.click(screen.getByRole('button', { name: 'Đã huỷ' }))
  expect(tabs[0]).toHaveTextContent('1')
  await userEvent.click(screen.getByRole('button', { name: 'Tất cả' }))
  const again = screen.getByText('Đêm Nhạc Đang Bán').closest('article')
  expect(within(again).getAllByRole('img', { name: /Mã QR/ }).length).toBe(customerOrder().tickets.length)
  expect(within(again).getByText('Hợp lệ')).toBeInTheDocument()
})

/* ---------- mẫu C, phương án A: mỗi vé một thẻ riêng ---------- */
test('an order with 3 tickets renders 3 cards, each with its own QR and code; the order total shows once', async () => {
  const t = customerOrder().tickets[0]
  orders = [
    customerOrder({
      total: 2700000,
      items: [{ tierId: 've-2', name: 'VIP', price: 900000, qty: 3 }],
      tickets: [
        { ...t, code: 'AAAA-1111', seat: 'A1' },
        { ...t, code: 'BBBB-2222', seat: 'A2' },
        { ...t, code: 'CCCC-3333', seat: 'A3', checkedInAt: new Date().toISOString() },
      ],
    }),
  ]
  const { container } = renderPage(<MyTicketsPage />)
  await screen.findAllByText('Đêm Nhạc Đang Bán')
  const cards = container.querySelectorAll('article')
  expect(cards).toHaveLength(3)
  const codes = ['AAAA-1111', 'BBBB-2222', 'CCCC-3333']
  cards.forEach((card, i) => {
    expect(within(card).getAllByRole('img', { name: /Mã QR/ })).toHaveLength(1)
    expect(within(card).getByText(codes[i])).toBeInTheDocument()
    expect(card).toHaveTextContent(`${i + 1}/3`)
  })
  const withTotal = [...cards].filter((c) => /Tổng đơn/.test(c.textContent))
  expect(withTotal).toHaveLength(1)
  expect(withTotal[0]).toBe(cards[0])
  expect(cards[2]).toHaveTextContent('Đã check-in lúc')
})
test('sự kiện đang diễn ra: vé vẫn ở "Sắp diễn ra", mã QR còn rõ và mở được', async () => {
  const start = new Date(Date.now() - 30 * 60000) // đã bắt đầu 30 phút, dài 2 tiếng rưỡi
  orders = [customerOrder({ start: start.toISOString(), startTime: '19:30', endTime: '22:00' })]
  renderPage(<MyTicketsPage />)
  const card = (await screen.findByText('Đêm Nhạc Đang Bán')).closest('article')
  expect(within(card).getByText('Hợp lệ')).toBeInTheDocument()
  expect(within(card).getByRole('button', { name: 'Mở mã QR' })).toBeInTheDocument()
})

test('không tải được đơn: nói rõ là lỗi mạng và cho thử lại, không báo "Chưa có vé nào"', async () => {
  const base = api.getMockImplementation()
  let down = true
  api.mockImplementation((path, opts) => (path === '/orders' && down ? Promise.reject(new Error('mất mạng')) : base(path, opts)))
  orders = [customerOrder()]
  renderPage(<MyTicketsPage />)
  expect(await screen.findByText('Không tải được vé của bạn')).toBeInTheDocument()
  expect(screen.queryByText('Chưa có vé nào')).toBeNull()
  down = false
  await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByText('Đêm Nhạc Đang Bán')).toBeInTheDocument()
})

/* ---------- Tìm kiếm đơn ---------- */
const other = (over = {}) => customerOrder({ id: 'TNVUOTNUI1', title: 'Anh Em Vượt Núi', tickets: [{ ...customerOrder().tickets[0], code: 'NUIN-0001' }], ...over })

test('search filters orders as you type, without accents; clearing brings all back', async () => {
  orders = [customerOrder(), other()]
  renderPage(<MyTicketsPage />)
  await userEvent.type(await screen.findByRole('searchbox', { name: 'Tìm đơn' }), 'vuot nui')
  expect(screen.getByText('Anh Em Vượt Núi')).toBeInTheDocument()
  expect(screen.queryByText('Đêm Nhạc Đang Bán')).toBeNull()
  expect(screen.getAllByRole('tab')[0]).toHaveTextContent('1')
  await userEvent.click(screen.getByRole('button', { name: 'Xoá nội dung tìm kiếm' }))
  expect(screen.getByText('Đêm Nhạc Đang Bán')).toBeInTheDocument()
})

test('match only in the other tab → a button goes there', async () => {
  orders = [customerOrder(), other({ start: '2020-01-01T19:30:00+07:00' })]
  renderPage(<MyTicketsPage />)
  await userEvent.type(await screen.findByRole('searchbox', { name: 'Tìm đơn' }), 'vuot nui')
  await userEvent.click(screen.getByRole('button', { name: 'Xem 1 đơn ở mục “Đã kết thúc”' }))
  expect(screen.getByText('Anh Em Vượt Núi')).toBeInTheDocument()
})

test('no match anywhere → says so and can clear the search', async () => {
  renderPage(<MyTicketsPage />)
  await userEvent.type(await screen.findByRole('searchbox', { name: 'Tìm đơn' }), 'khong co')
  expect(screen.getByText('Không tìm thấy đơn nào khớp')).toBeInTheDocument()
  expect(screen.queryByText('Chưa có vé nào')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Xoá tìm kiếm' }))
  expect(screen.getByText('Đêm Nhạc Đang Bán')).toBeInTheDocument()
})

test('account without orders has no search box', async () => {
  orders = []
  renderPage(<MyTicketsPage />)
  await screen.findByText('Chưa có vé nào')
  expect(screen.queryByRole('searchbox', { name: 'Tìm đơn' })).toBeNull()
})
