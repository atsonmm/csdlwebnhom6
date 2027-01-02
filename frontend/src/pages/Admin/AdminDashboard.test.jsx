import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'
import AdminDashboard from './AdminDashboard'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const ADMIN = { id: 1, name: 'Quản trị', email: 'admin@x.vn', phone: null, role: 'admin' }
const order = (id, status) => ({ id, event: 'Sự kiện A', amount: 400000, status, createdAt: '2026-11-07T10:00:00+07:00', customer: 'Khách', tickets: 2 })
const OVERVIEW = {
  pending: [],
  orders: [order('TN-PAID01', 'paid'), order('TN-REFD01', 'refunded')],
  totals: { revenue: 30_000_000, orgRevenue: 20_000_000, platformRevenue: 10_000_000, fee: 1_234_000, resaleFee: 2_500_000, orders: 1, tickets: 2,
            customers: 3, organizers: 1, approvedEvents: 1 },
}

let WITHDRAWALS
let LISTINGS
const WD = { id: 3, amount: 8000000, bankName: 'Vietcombank', accountNo: '0123456789', accountName: 'A', status: 'pending', note: null,
  createdAt: '2026-11-22T10:00:00+07:00', processedAt: null, orgName: 'Công ty Sắc Màu', orgAvailable: 1420000, covered: true, code: 'RT-000003',
  transfer: { memo: 'RT000003', qr: 'QR-RT000003' } }

const REPORT = {
  ...fixture('org-reports'),
  series: ['2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02'].map((key, i) => ({
    key, label: `T ${key.slice(8)}/${key.slice(5, 7)}`, revenue: (i + 1) * 1_000_000, tickets: i + 1, orders: i + 1 })),
  byEvent: Array.from({ length: 7 }, (_, i) => ({ eventId: i + 1, title: `Sự kiện số ${i + 1}`, revenue: (7 - i) * 1_000_000,
    tickets: 7 - i, orders: 1, fee: 0, net: 0 })),
  byOrganizer: [],
}

let REFUNDS

beforeEach(() => {
  REFUNDS = []
  WITHDRAWALS = []
  LISTINGS = []
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: ADMIN },
    '/orders': { orders: [] },
    '/admin/overview': OVERVIEW,
    '/admin/organizers': { organizers: [] },
    '/admin/events/stale*': { events: [] },
    '/admin/organizer-applications*': { pending: 0, applications: [] },
    '/admin/withdrawals*': () => ({ withdrawals: WITHDRAWALS }),
    '/admin/resale-withdrawals*': { withdrawals: [] },
    '/admin/refund-requests*': () => ({ refunds: REFUNDS }),
    '/admin/resale-listings*': () => ({ listings: LISTINGS }),
    '/admin/audit*': { items: [{ id: 1, action: 'user_lock', targetType: 'user', targetId: '5', summary: 'Khoá tài khoản bad@x.vn', adminName: 'Quản trị', createdAt: '2026-11-22T10:00:00+07:00' }], total: 1, page: 1, pageSize: 20 },
    '/admin/users*': { users: [{ id: 5, name: 'Người Xấu', email: 'bad@x.vn', phone: null, role: 'customer', orgName: null, createdAt: '2026-11-20T10:00:00+07:00', locked: false, lockedReason: null }], total: 1, page: 1, pageSize: 20 },
    '/admin/reports*': REPORT,
    '/admin/tickets/*': {
      ticket: { code: 'K7QF-29XM', orderId: 'TNK7QF29XM', eventId: 42, eventTitle: 'Đêm Nhạc Đang Bán', showId: 's', startsAt: '2026-12-30T19:30:00+07:00',
                tierName: 'VIP', seat: null, buyerName: 'Phạm Minh Khoa', checkedInAt: null },
      order: { id: 'TNK7QF29XM', status: 'refunded', total: 600000, createdAt: '2026-11-06T20:40:05+07:00', buyerName: 'Phạm Minh Khoa', buyerEmail: 'k@x.vn' },
      event: { id: 42, title: 'Đêm Nhạc Đang Bán', slug: 'x', status: 'approved', orgName: null },
    },
    '/admin/order-events*': { events: [{ eventId: 42, title: 'Đêm Nhạc Đang Bán', orgName: null, orders: 2, paidOrders: 1, tickets: 1, checkedIn: 0, revenue: 850000, lastOrderAt: '2026-11-07T05:12:18+07:00' }] },
    '/admin/orders*': { ...fixture('org-orders'), orders: fixture('org-orders').orders.map((o) => ({ ...o, orgName: null })) },
  }))
})

test('order ledger: event list → event page (kept in the address) → back to the list', async () => {
  renderPage(<AdminDashboard />, { route: '/?muc=orders' })
  await userEvent.click(await screen.findByRole('button', { name: 'Đêm Nhạc Đang Bán' }))
  expect(await screen.findByText('TNK7QF29XM')).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith(expect.stringMatching(/^\/admin\/orders\?(.*&)?eventId=42/))
  expect(screen.queryByRole('textbox', { name: 'Tra mã vé' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Tất cả sự kiện' }))
  expect(await screen.findByRole('table', { name: 'Đơn theo sự kiện' })).toBeInTheDocument()
})

test('money: event list opens the money page of one event with its ticket types', async () => {
  renderPage(<AdminDashboard />, { route: '/?muc=money' })
  const list = await screen.findByRole('table', { name: 'Theo sự kiện' })
  expect(screen.queryByRole('table', { name: 'Theo hạng vé' })).toBeNull()
  const first = within(list).getAllByRole('button')[0]
  const title = first.textContent
  await userEvent.click(first)
  expect(await screen.findByRole('table', { name: 'Theo hạng vé' })).toBeInTheDocument()
  expect(screen.queryByRole('table', { name: 'Theo sự kiện' })).toBeNull()
  expect(screen.getByRole('heading', { name: title })).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith(expect.stringMatching(/^\/admin\/reports\?.*eventId=\d+/))
})

test('order ledger of one event is the real /admin/orders (refunded shows "Đã hoàn"); no fake resend button', async () => {
  renderPage(<AdminDashboard />, { route: '/?muc=orders&sk=42' })
  const row = (await screen.findByText('TNK7QF29XM')).closest('li')
  expect(row).toHaveTextContent('Đã hoàn')
  expect(row).not.toHaveTextContent('Đã trả')
  expect(screen.queryByText('TN-REFD01')).toBeNull() // bảng 10 đơn cũ của /admin/overview đã bỏ
  expect(screen.queryByText('Gửi lại vé qua email')).toBeNull()
})

test('platform fee comes from totals.fee; platform-owned revenue shown separately', async () => {
  renderPage(<AdminDashboard />)
  expect(await screen.findByText(/phí sàn 5%: 1,2 tr/)).toBeInTheDocument()
  expect(screen.getByText(/phí bán lại: 2,5 tr/)).toBeInTheDocument()
  expect(screen.getByText(/sàn tự bán: 10 tr/)).toBeInTheDocument()
})

const reportCall = () => api.mock.calls.map(([p]) => p).find((p) => p.startsWith('/admin/reports'))

test('no sample data: weekly chart on the desk comes from /admin/reports', async () => {
  renderPage(<AdminDashboard />)
  expect(await screen.findByTitle('T 02/11: 6 tr')).toBeInTheDocument()
  const q = new URLSearchParams(reportCall().split('?')[1])
  expect(q.get('groupBy')).toBe('week')
  const from = new Date(`${q.get('from')}T00:00:00`)
  expect(from.getDay()).toBe(1) // thứ Hai
  expect((new Date(`${q.get('to')}T00:00:00`) - from) / 86400000).toBeGreaterThanOrEqual(35)
  expect(screen.queryByText('DỮ LIỆU MẪU')).toBeNull()
})

test('menu has 5 groups; "Ban tổ chức & người dùng" opens the organizers list with a Người dùng tab', async () => {
  renderPage(<AdminDashboard />)
  await screen.findByTitle('T 02/11: 6 tr')
  expect(screen.queryByText('Hàng chờ ảo')).toBeNull()
  expect(screen.queryByText('Cấu hình hệ thống')).toBeNull()
  const nav = screen.getAllByRole('navigation', { name: 'Điều hướng bảng điều khiển' })[0]
  expect(within(nav).getAllByRole('button').map((b) => b.textContent.replace(/\d+$/, ''))).toEqual(['Bàn làm việc', 'Sự kiện', 'Ban tổ chức & người dùng', 'Đơn & vé', 'Tiền'])
  await userEvent.click(within(nav).getByRole('button', { name: /^Ban tổ chức/ }))
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Ban tổ chức & người dùng')
  expect(screen.getByText('Chưa có ban tổ chức nào.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('tab', { name: 'Người dùng' }))
  expect(await screen.findByText('Người Xấu')).toBeInTheDocument()
})

test('ticket lookup in the order ledger links to the order', async () => {
  renderPage(<AdminDashboard />, { route: '/?muc=orders' })
  await userEvent.type(await screen.findByRole('textbox', { name: 'Tra mã vé' }), 'K7QF-29XM{Enter}')
  expect(await screen.findByText('Đơn đã hoàn')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Xem đơn trong sổ' }))
  await waitFor(() => expect(api).toHaveBeenCalledWith(expect.stringMatching(/^\/admin\/orders\?q=TNK7QF29XM.*eventId=42/)))
  expect(screen.getByRole('searchbox', { name: 'Tìm mã đơn, tên, email, SĐT' })).toHaveValue('TNK7QF29XM')
})

test('desk queue gathers withdrawals + low-price listings; organizer payout opens the money page', async () => {
  WITHDRAWALS = [WD]
  LISTINGS = [{ id: 'RSL000000001', eventTitle: 'Show A', tierName: 'Thường', price: 100000, facePrice: 400000, qty: 2, status: 'listed',
                sellerName: 'Mới Toanh', createdAt: '2026-11-22T09:00:00+07:00', flags: ['low_price'] }]
  renderPage(<AdminDashboard />)
  expect(await screen.findByText(/Hôm nay có 2 việc cần bạn quyết định/)).toBeInTheDocument()
  const queue = screen.getByRole('region', { name: 'Cần xử lý' })
  expect(within(queue).getByText(/8\.000\.000 ₫ · Công ty Sắc Màu/)).toBeInTheDocument()
  expect(within(queue).getByText(/25% giá gốc/)).toBeInTheDocument()
  expect(within(queue).getByText(/RT-000003 .* hợp lệ/)).toBeInTheDocument()
  await userEvent.click(within(queue).getByRole('button', { name: 'Xử lý' }))
  expect(await screen.findByRole('button', { name: 'Chuyển tiền' })).toBeInTheDocument()
  expect(api).not.toHaveBeenCalledWith('/admin/withdrawals/3/decide', expect.anything())
})

test('audit log reachable from the desk feed', async () => {
  renderPage(<AdminDashboard />)
  expect(await screen.findByText('Khoá tài khoản bad@x.vn')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Xem toàn bộ nhật ký' }))
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Nhật ký thao tác')
  expect(await screen.findByRole('list', { name: 'Nhật ký' })).toHaveTextContent('Khoá tài khoản')
})

test('locking a user asks for a reason, then POSTs /admin/users/{id}/lock', async () => {
  renderPage(<AdminDashboard />, { route: '/?muc=people&tab=users' })
  await userEvent.click(await screen.findByRole('button', { name: 'Khoá' }))
  const ok = screen.getByRole('button', { name: 'Xác nhận khoá' })
  expect(ok).toBeDisabled()
  await userEvent.type(screen.getByLabelText('Lý do khoá'), 'Nghi ngờ gian lận')
  await userEvent.click(ok)
  await waitFor(() => expect(api).toHaveBeenCalledWith('/admin/users/5/lock', expect.objectContaining({ body: { locked: true, reason: 'Nghi ngờ gian lận' } })))
})

test('resale listings tab removes a flagged listing with a reason', async () => {
  LISTINGS = [{ id: 'RSL000000001', eventTitle: 'Show A', tierName: 'Thường', price: 100000, facePrice: 400000, qty: 2, status: 'listed',
                sellerName: 'Mới Toanh', createdAt: '2026-11-22T09:00:00+07:00', flags: ['low_price', 'new_seller'] }]
  renderPage(<AdminDashboard />, { route: '/?muc=orders&tab=listings' })
  expect(await screen.findByText('Giá < 50% giá gốc')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Gỡ tin' }))
  await userEvent.type(screen.getByLabelText('Lý do gỡ tin'), 'Giá bất thường')
  await userEvent.click(screen.getByRole('button', { name: 'Xác nhận gỡ' }))
  await waitFor(() => expect(api).toHaveBeenCalledWith('/admin/resale-listings/RSL000000001/remove', expect.objectContaining({ body: { reason: 'Giá bất thường' } })))
})

const PENDING = { id: 44, title: 'Show Chờ Duyệt', category: 'nhac-song', city: 'Hà Nội', venue: 'Nhà hát', date: '2027-03-01', startTime: '19:30', orgName: 'BTC A',
  createdAt: '2026-12-30T10:00:00+07:00', capacity: 100, minPrice: 100000 }
const withPending = (status, locked = false) => {
  const real = api.getMockImplementation()
  api.mockImplementation(async (path, opts) => {
    if (path === '/admin/overview') return { ...OVERVIEW, pending: [PENDING] }
    if (path === '/admin/events/44') return { event: { ...fixture('event-zones'), related: [] }, summary: { ...PENDING, phase: 'pending', sold: 0, revenue: 0 }, organizer: null,
      review: { checklist: [{ key: 'media', label: 'Poster & banner', status, note: 'Thiếu banner' }], organizerStats: { locked }, duplicateEvents: [], previousRejection: null, detail: null } }
    if (path === '/admin/events/44/review') return { ok: true, status: 'approved' }
    return real(path, opts)
  })
}
const reviewed = () => api.mock.calls.filter(([p]) => p === '/admin/events/44/review')

test.each([['fail', false], ['pass', true]])('quick approve (check %s, locked %s) opens the file instead of approving', async (status, locked) => {
  withPending(status, locked)
  renderPage(<AdminDashboard />, { route: '/?muc=events' })
  await userEvent.click(await screen.findByRole('button', { name: 'Đóng dấu duyệt' }))
  expect(await screen.findByRole('dialog', { name: 'Xem trước hồ sơ sự kiện' })).toBeInTheDocument()
  expect(reviewed()).toEqual([])
})

test('quick approve from the desk goes through when every check passes', async () => {
  withPending('pass')
  renderPage(<AdminDashboard />)
  await userEvent.click(await screen.findByRole('button', { name: 'Duyệt' }))
  await waitFor(() => expect(reviewed()).toHaveLength(1))
})

test('a resale withdrawal on the desk opens the resale list, without paying in one tap', async () => {
  const real = api.getMockImplementation()
  const w = { id: 5, amount: 80000, bankName: 'ACB', accountNo: '9876543210', accountName: 'A', status: 'pending', createdAt: '2026-11-08T10:15:00+07:00', userName: 'Khách Bán Lại', userAvailable: 0 }
  api.mockImplementation(async (path, opts) => (path.startsWith('/admin/resale-withdrawals') ? { withdrawals: [w] } : real(path, opts)))
  renderPage(<AdminDashboard />)
  await userEvent.click(await screen.findByRole('button', { name: 'Xử lý' }))
  expect(await screen.findByRole('tab', { name: 'Bán lại vé' })).toHaveAttribute('aria-selected', 'true')
  expect(await screen.findByText(/STK 9876543210/)).toBeInTheDocument()
  expect(api).not.toHaveBeenCalledWith('/admin/resale-withdrawals/5/decide', expect.anything())
})

test('a refund request shows on the desk and opens the refund tab', async () => {
  REFUNDS = [{ id: 8, orderId: 'TNP9A4A8DA', userName: 'Lê Thu Hà', eventTitle: 'Đêm Nhạc', startsAt: '2027-02-01T19:30:00+07:00', reason: 'other', detail: 'Mô tả lý do',
    amount: 900000, bankName: 'ACB', accountNo: '9876543210', accountName: 'LE THU HA', status: 'pending', note: null, createdAt: '2026-12-08T10:15:00+07:00', processedAt: null }]
  renderPage(<AdminDashboard />)
  expect(await screen.findByText(/đơn TNP9A4A8DA · Lê Thu Hà/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Xử lý' }))
  expect(await screen.findByRole('list', { name: 'Yêu cầu hoàn tiền' })).toHaveTextContent('9876543210')
})
