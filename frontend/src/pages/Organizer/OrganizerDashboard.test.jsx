import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import { resetEventDetailCache } from '@/hooks/useEventDetail'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'
import OrganizerDashboard from './OrganizerDashboard'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const ME = { ...fixture('org-me'), organizer: { ...fixture('org-me').organizer, payout: { bankName: 'Vietcombank', last4: '6789', accountHolder: 'CONG TY' } } }
const STATS = fixture('org-stats')
const DETAIL = fixture('org-event-detail')
const ON_SALE = ME.events.find((e) => e.phase === 'on-sale')
const UPCOMING = ME.events.find((e) => e.phase === 'upcoming-sale')
const ORGANIZER = { id: 7, name: 'BTC Fixture', email: 'btc@fixture.vn', phone: null, role: 'organizer' }
let posted

function Where() {
  const loc = useLocation()
  return <output data-testid="where">{loc.pathname + loc.search}</output>
}

function setup({ stats = STATS, route = '/ban-to-chuc' } = {}) {
  posted = null
  resetEventDetailCache()
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: ORGANIZER },
    '/orders': { orders: [] },
    '/organizer/me': ME,
    '/organizer/orders*': fixture('org-orders'),
    '/organizer/reports*': fixture('org-reports'),
    '/organizer/stats?days=7': stats,
    '/organizer/venue-maps': { maps: [] },
    '/locations/provinces': { provinces: [{ code: 1, name: 'Thành phố Hà Nội', shortName: 'Hà Nội' }, { code: 79, name: 'Thành phố Hồ Chí Minh', shortName: 'TP.HCM' }] },
    '/locations/provinces/1/wards': { wards: [{ code: 70, name: 'Phường Hoàn Kiếm' }, { code: 82, name: 'Phường Cửa Nam' }] },
    '/locations/provinces/79/wards': { wards: [{ code: 26734, name: 'Phường Sài Gòn' }] },
    [`/organizer/events/${ON_SALE.id}`]: DETAIL,
    '/organizer/events': (path, opts) => {
      posted = opts.body
      return { event: { ...ON_SALE, id: 999, title: opts.body.title } }
    },
  }))
  return renderPage(<><OrganizerDashboard /><Where /></>, { path: '/ban-to-chuc', route })
}

beforeEach(() => setup())
/** Mở thẳng trang "Sự kiện của tôi" */
const onEvents = () => {
  cleanup()
  setup({ route: '/ban-to-chuc?muc=events' })
}

test('chart uses real stats; "Số vé" tab switches the values', async () => {
  const best = STATS.days.reduce((a, b) => (b.revenue > a.revenue ? b : a))
  expect(await screen.findByTitle(`${best.label}: ${best.revenue.toLocaleString('vi-VN')} ₫`)).toBeInTheDocument()
  expect(screen.queryByText('DỮ LIỆU MẪU')).toBeNull()
  await userEvent.click(screen.getByRole('tab', { name: 'Số vé' }))
  expect(screen.getByTitle(`${best.label}: ${best.tickets}`)).toBeInTheDocument()
})

test('no orders in 7 days → empty state, never NaN', async () => {
  setup({ stats: { days: STATS.days.map((d) => ({ ...d, revenue: 0, tickets: 0 })) } })
  expect(await screen.findByText('Chưa có đơn trong 7 ngày qua')).toBeInTheDocument()
  expect(document.body.textContent).not.toMatch(/NaN/)
})

test('filter tabs show counts and filter the drawer list via ?loc=', async () => {
  onEvents()
  const tab = await screen.findByRole('tab', { name: 'Sắp mở bán (1)' }) // chờ dữ liệu về rồi mới có số đếm
  await userEvent.click(tab)
  expect(screen.getByTestId('where')).toHaveTextContent('/ban-to-chuc?muc=events&loc=sap-mo-ban')
  const list = screen.getByRole('list', { name: 'Danh sách sự kiện' })
  expect(within(list).getByText(UPCOMING.title)).toBeInTheDocument()
  expect(within(list).queryByText(ON_SALE.title)).toBeNull()
  expect(within(list).getByText(/^Sắp mở bán · \d{2}\/\d{2} 10:00$/)).toBeInTheDocument()
})

test('"Chờ duyệt" tab includes rejected events with their reason', async () => {
  onEvents()
  await userEvent.click(await screen.findByRole('tab', { name: 'Chờ duyệt (2)' }))
  const list = screen.getByRole('list', { name: 'Danh sách sự kiện' })
  expect(within(list).getAllByRole('listitem')).toHaveLength(2)
  expect(within(list).getByText(/Thiếu ảnh bìa/)).toBeInTheDocument()
})

test('clicking an event opens its drawer with money from the API; clicking again closes it', async () => {
  onEvents()
  const toggle = await screen.findByRole('button', { name: new RegExp(ON_SALE.title) })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await userEvent.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  expect(api).toHaveBeenCalledWith(`/organizer/events/${ON_SALE.id}`)
  const panel = await screen.findByRole('region', { name: `Chi tiết ${ON_SALE.title}` })
  expect(within(panel).getByText(`−${DETAIL.money.discount.toLocaleString('vi-VN')} ₫`)).toBeInTheDocument()
  expect(within(panel).getByText(`${DETAIL.money.net.toLocaleString('vi-VN')} ₫`)).toBeInTheDocument()
  expect(within(panel).getByText('Vé thường')).toBeInTheDocument()
  await userEvent.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('region', { name: `Chi tiết ${ON_SALE.title}` })).toBeNull()
})

/** Đi qua wizard 4 bước tạo sự kiện (Task wizard 2026-11-09) */
async function createThroughWizard({ saleStart } = {}) {
  await userEvent.click(await screen.findByRole('button', { name: '+ Tạo sự kiện' }))
  const set = (label, value) => fireEvent.change(screen.getByLabelText(label, { exact: false }), { target: { value } })
  const next = () => userEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }))
  set('Tên sự kiện', 'Đêm Nhạc Mới')
  set('Tên địa điểm', 'Nhà hát Lớn')
  await screen.findByRole('option', { name: 'Thành phố Hà Nội' })
  set('Tỉnh / Thành phố', '1')
  set('Số nhà, tên đường', '1 Tràng Tiền')
  set('Đoạn chữ 1', 'Giới thiệu đủ dài cho sự kiện mới.')
  await next()
  set('Ngày diễn', '2026-12-30')
  set('Giá (₫)', '300000')
  set('Số lượng', '100')
  await next()
  if (saleStart) set('Mở bán lúc', saleStart)
  await next()
  await userEvent.click(screen.getByRole('button', { name: 'Gửi sàn duyệt' }))
  await waitFor(() => expect(posted).not.toBeNull())
}

test('create wizard sends saleStart from "Mở bán lúc"', async () => {
  await createThroughWizard({ saleStart: '2026-12-01T10:00' })
  expect(posted.saleStart).toBe('2026-12-01T10:00')
  expect(posted.title).toBe('Đêm Nhạc Mới')
})

test('empty "Mở bán lúc" sends an empty saleStart (server: open when approved)', async () => {
  await createThroughWizard()
  expect(posted.saleStart).toBe('')
})

test('open drawer refreshes when the 15-second dashboard refresh brings new sales', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    onEvents()
    const toggle = await screen.findByRole('button', { name: new RegExp(ON_SALE.title) })
    await userEvent.click(toggle)
    const panel = await screen.findByRole('region', { name: `Chi tiết ${ON_SALE.title}` })
    expect(within(panel).getByText(`${DETAIL.money.net.toLocaleString('vi-VN')} ₫`)).toBeInTheDocument()

    // Có thêm một đơn: /organizer/me đổi số bán, chi tiết đổi số tiền
    const newer = { ...DETAIL, money: { ...DETAIL.money, revenue: DETAIL.money.revenue + 300000, fee: DETAIL.money.fee + 15000,
                                         net: DETAIL.money.net + 285000, orders: DETAIL.money.orders + 1 } }
    const me2 = { ...ME, events: ME.events.map((e) => (e.id === ON_SALE.id ? { ...e, sold: e.sold + 1, revenue: e.revenue + 300000 } : e)) }
    const base = api.getMockImplementation()
    api.mockImplementation(async (path, opts) => {
      if (path === '/organizer/me') return me2
      if (path === `/organizer/events/${ON_SALE.id}`) return newer
      return base(path, opts)
    })
    await act(async () => vi.advanceTimersByTimeAsync(15000))
    expect(await within(panel).findByText(`${newer.money.net.toLocaleString('vi-VN')} ₫`)).toBeInTheDocument()
  } finally {
    vi.useRealTimers()
  }
})

test('"Hoá đơn & đơn hàng" opens the orders ledger (no "coming soon" toast)', async () => {
  await screen.findByText(ON_SALE.title)
  const nav = screen.getAllByRole('navigation', { name: 'Điều hướng bảng điều khiển' })[0]
  await userEvent.click(within(nav).getByRole('button', { name: 'Hoá đơn & đơn hàng' }))
  expect(await screen.findByText('TNP9A4A8DA')).toBeInTheDocument()
  expect(within(nav).getByRole('button', { name: 'Hoá đơn & đơn hàng' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Hoá đơn & đơn hàng')
  expect(screen.queryByText(/sẽ có ở bước tiếp theo/)).toBeNull()
  expect(api).toHaveBeenCalledWith(expect.stringMatching(/^\/organizer\/orders\?/))
})

test('"Báo cáo doanh thu" opens the reports view', async () => {
  await screen.findByText(ON_SALE.title)
  const nav = screen.getAllByRole('navigation', { name: 'Điều hướng bảng điều khiển' })[0]
  await userEvent.click(within(nav).getByRole('button', { name: 'Báo cáo doanh thu' }))
  expect(await screen.findByRole('table', { name: 'Theo hạng vé' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Báo cáo doanh thu')
  expect(screen.queryByText(/sẽ có ở bước tiếp theo/)).toBeNull()
})

test('"Soát vé tại cổng" opens the gate view with the code box focused (desktop width)', async () => {
  window.matchMedia = (q) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} }) // ≥ 1024px: bố cục hai cột
  await screen.findByText(ON_SALE.title)
  const nav = screen.getAllByRole('navigation', { name: 'Điều hướng bảng điều khiển' })[0]
  await userEvent.click(within(nav).getByRole('button', { name: 'Soát vé tại cổng' }))
  expect(await screen.findByRole('textbox', { name: 'Mã vé' })).toHaveFocus()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Soát vé tại cổng')
  expect(screen.queryByText(/sẽ có ở bước tiếp theo/)).toBeNull()
})


/* ---------- Task D3: Sửa / Huỷ sự kiện từ ngăn kéo ---------- */
const PENDING = ME.events.find((e) => e.phase === 'pending')
const formOf = (ev, tiers) => ({
  title: ev.title, category: ev.category, city: ev.city, venue: ev.venue, address: '1 Tràng Tiền', date: ev.date,
  startTime: ev.startTime, endTime: '22:00', description: 'Đêm nhạc mở màn mùa đông với nhiều nghệ sĩ.', saleStart: '',
  layout: 'list', mapId: null, prices: null, tiers,
})
const SOLD_TIERS = [
  { id: 've-1', name: 'Vé thường', price: 300000, quantity: 100, perks: '', sold: 2 },
  { id: 've-2', name: 'VIP', price: 900000, quantity: 20, perks: '', sold: 0 },
]
let calls

function setupEdit({ mode = 'limited', target = ON_SALE, patchError = null, orders = DETAIL.money.orders, route = '/ban-to-chuc?muc=events' } = {}) {
  cleanup() // bỏ cây render của beforeEach
  calls = []
  resetEventDetailCache()
  api.mockReset()
  const detail = { ...DETAIL, money: { ...DETAIL.money, orders }, form: formOf(target, SOLD_TIERS),
                   editable: { mode, saleStart: mode === 'full' } }
  api.mockImplementation(fakeApi({
    '/auth/me': { user: ORGANIZER },
    '/orders': { orders: [] },
    '/organizer/me': () => {
      calls.push(['GET', '/organizer/me'])
      return ME
    },
    '/organizer/stats?days=7': STATS,
    '/organizer/venue-maps': { maps: [] },
    '/locations/provinces': { provinces: [{ code: 1, name: 'Thành phố Hà Nội', shortName: 'Hà Nội' }, { code: 79, name: 'Thành phố Hồ Chí Minh', shortName: 'TP.HCM' }] },
    '/locations/provinces/1/wards': { wards: [{ code: 70, name: 'Phường Hoàn Kiếm' }, { code: 82, name: 'Phường Cửa Nam' }] },
    '/locations/provinces/79/wards': { wards: [{ code: 26734, name: 'Phường Sài Gòn' }] },
    [`/organizer/events/${target.id}`]: (path, opts) => {
      const method = opts.method || 'GET'
      calls.push([method, path, opts.body])
      if (method === 'PATCH') {
        if (patchError) {
          const e = new Error(patchError)
          e.status = 409
          throw e
        }
        return { event: { ...target, title: opts.body.title } }
      }
      if (method === 'DELETE') return orders ? { deleted: false, refundedOrders: orders, refundedAmount: 1450000, event: target } : { deleted: true }
      return detail
    },
  }))
  return renderPage(<><OrganizerDashboard /><Where /></>, { path: '/ban-to-chuc', route })
}

async function openDrawer(ev) {
  await userEvent.click(await screen.findByRole('button', { name: new RegExp(ev.title) }))
  return screen.findByRole('region', { name: `Chi tiết ${ev.title}` })
}

const goStep = (name) => userEvent.click(within(screen.getByRole('list', { name: 'Các bước tạo sự kiện' })).getByRole('button', { name: new RegExp(name) }))

test('on-sale event: "Sửa sự kiện" opens the prefilled wizard with locked fields; saving sends PATCH with tier ids', async () => {
  setupEdit()
  const panel = await openDrawer(ON_SALE)
  await userEvent.click(within(panel).getByRole('button', { name: 'Sửa sự kiện' }))
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sửa sự kiện')
  const title = screen.getByLabelText('Tên sự kiện', { exact: false })
  expect(title).toHaveValue(ON_SALE.title)
  expect(title).toBeDisabled()
  for (const label of ['Tỉnh / Thành phố', 'Địa điểm']) expect(screen.getByLabelText(label, { exact: false })).toBeDisabled()
  expect(screen.getByLabelText('Địa chỉ')).toBeEnabled()
  fireEvent.change(screen.getByLabelText('Địa chỉ'), { target: { value: '99 Phố Huế' } })
  await goStep('Thời gian & Loại vé')
  for (const label of ['Ngày diễn', 'Bắt đầu', 'Kết thúc']) expect(screen.getByLabelText(label, { exact: false })).toBeDisabled()
  // hạng đã bán: khoá giá, không xoá được, số lượng tối thiểu = đã bán
  expect(screen.getAllByLabelText('Giá (₫)')[0]).toBeDisabled()
  expect(screen.getAllByLabelText('Giá (₫)')[1]).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Xoá loại vé 1' })).toBeDisabled()
  expect(screen.getAllByLabelText(/^Số lượng/)[0]).toHaveAttribute('min', '2')
  expect(screen.getAllByLabelText(/^Số lượng/)[0].closest('label')).toHaveTextContent('đã bán 2')
  await goStep('Cài đặt')
  expect(screen.getByLabelText('Mở bán lúc', { exact: false })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  await waitFor(() => expect(calls.some(([m]) => m === 'PATCH')).toBe(true))
  const body = calls.find(([m]) => m === 'PATCH')[2]
  expect(body).toMatchObject({ title: ON_SALE.title, address: '99 Phố Huế', date: ON_SALE.date, saleStart: '' })
  expect(body.tiers).toEqual([
    { id: 've-1', name: 'Vé thường', price: 300000, quantity: 100, perks: '', maxPerOrder: 10 },
    { id: 've-2', name: 'VIP', price: 900000, quantity: 20, perks: '', maxPerOrder: 10 },
  ])
  expect(await screen.findByText(/Đã lưu thay đổi/)).toBeInTheDocument()
})

test('pending event: every field is editable', async () => {
  setupEdit({ mode: 'full', target: PENDING })
  const panel = await openDrawer(PENDING)
  await userEvent.click(within(panel).getByRole('button', { name: 'Sửa sự kiện' }))
  expect(screen.getByLabelText('Tên sự kiện', { exact: false })).toBeEnabled()
  await goStep('Thời gian & Loại vé')
  expect(screen.getByLabelText('Ngày diễn', { exact: false })).toBeEnabled()
  await goStep('Cài đặt')
  expect(screen.getByLabelText('Mở bán lúc', { exact: false })).toBeEnabled()
})

test('"Sửa sự kiện" is hidden when the event can no longer be edited', async () => {
  setupEdit({ mode: 'none' })
  const panel = await openDrawer(ON_SALE)
  await within(panel).findByText('Vé thường')
  expect(within(panel).queryByRole('button', { name: 'Sửa sự kiện' })).toBeNull()
})

test('409 from the server is shown inside the edit form', async () => {
  setupEdit({ patchError: 'Loại vé “Vé thường” đã có người mua, không đổi được giá' })
  const panel = await openDrawer(ON_SALE)
  await userEvent.click(within(panel).getByRole('button', { name: 'Sửa sự kiện' }))
  await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Loại vé “Vé thường” đã có người mua, không đổi được giá')
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sửa sự kiện')
})

test('"Huỷ sự kiện": dialog shows refunds, needs a reason and the exact title, then DELETEs and reloads', async () => {
  setupEdit()
  const panel = await openDrawer(ON_SALE)
  await userEvent.click(within(panel).getByRole('button', { name: 'Huỷ sự kiện' }))
  const dialog = screen.getByRole('dialog', { name: `Huỷ “${ON_SALE.title}”` })
  expect(dialog).toHaveTextContent(`${DETAIL.money.orders} đơn`)
  expect(dialog).toHaveTextContent('1.450.000 ₫')
  const confirm = within(dialog).getByRole('button', { name: 'Huỷ sự kiện' })
  expect(confirm).toBeDisabled()
  await userEvent.type(within(dialog).getByLabelText('Lý do huỷ'), 'Ca sĩ ốm nặng')
  await userEvent.type(within(dialog).getByLabelText(/Gõ lại tên sự kiện/), 'sai tên')
  expect(confirm).toBeDisabled()
  await userEvent.clear(within(dialog).getByLabelText(/Gõ lại tên sự kiện/))
  await userEvent.type(within(dialog).getByLabelText(/Gõ lại tên sự kiện/), ON_SALE.title)
  expect(confirm).toBeEnabled()
  const before = calls.filter(([, p]) => p === '/organizer/me').length
  await userEvent.click(confirm)
  await waitFor(() => expect(calls.some(([m]) => m === 'DELETE')).toBe(true))
  expect(calls.find(([m]) => m === 'DELETE')[2]).toEqual({ reason: 'Ca sĩ ốm nặng' })
  expect(await screen.findByText(`Đã huỷ sự kiện và hoàn tiền ${DETAIL.money.orders} đơn`)).toBeInTheDocument()
  await waitFor(() => expect(calls.filter(([, p]) => p === '/organizer/me').length).toBeGreaterThan(before))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('cancel dialog without orders: no reason needed, event is deleted', async () => {
  setupEdit({ mode: 'full', target: PENDING, orders: 0 })
  const panel = await openDrawer(PENDING)
  await userEvent.click(within(panel).getByRole('button', { name: 'Huỷ sự kiện' }))
  const dialog = screen.getByRole('dialog')
  expect(within(dialog).queryByLabelText('Lý do huỷ')).toBeNull()
  expect(dialog).toHaveTextContent('xoá hẳn')
  await userEvent.type(within(dialog).getByLabelText(/Gõ lại tên sự kiện/), PENDING.title)
  await userEvent.click(within(dialog).getByRole('button', { name: 'Huỷ sự kiện' }))
  expect(await screen.findByText(`Đã xoá sự kiện “${PENDING.title}”`)).toBeInTheDocument()
})

test('the section being viewed lives in the address, so a reload stays on it', async () => {
  await userEvent.click((await screen.findAllByRole('button', { name: 'Báo cáo doanh thu' }))[0])
  expect(screen.getByTestId('where')).toHaveTextContent('/ban-to-chuc?muc=reports')

  cleanup()
  setup({ route: '/ban-to-chuc?muc=reports' }) // tải lại trang ở đúng địa chỉ đó
  expect(await screen.findByRole('heading', { level: 1, name: 'Báo cáo doanh thu' })).toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Danh sách sự kiện' })).toBeNull()
})

test('reload on the edit screen loads the event again and reopens the wizard', async () => {
  setupEdit({ route: `/ban-to-chuc?muc=edit&id=${ON_SALE.id}` })
  expect(await screen.findByRole('heading', { level: 1, name: 'Sửa sự kiện' })).toBeInTheDocument()
  expect(await screen.findByLabelText('Tên sự kiện', { exact: false })).toHaveValue(ON_SALE.title)
})

test('phone top bar has a one-tap "Soát vé" link to the full-screen gate scanner', async () => {
  await screen.findByText(ON_SALE.title)
  const link = screen.getByRole('link', { name: 'Soát vé' })
  expect(link).toHaveAttribute('href', '/ban-to-chuc/soat-ve')
})
test('"Sổ cái hôm nay" and "Sự kiện của tôi" are two different pages', async () => {
  const ledger = await screen.findByRole('list', { name: 'Sự kiện đang theo dõi' })
  expect(within(ledger).getAllByRole('listitem').length).toBeLessThanOrEqual(4)
  expect(screen.getByText('Hoá đơn mới')).toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Danh sách sự kiện' })).toBeNull()

  const item = screen.getAllByRole('button', { name: /^Sự kiện của tôi/ })[0]
  await userEvent.click(item)
  expect(screen.getByTestId('where')).toHaveTextContent('/ban-to-chuc?muc=events')
  expect(screen.getByRole('heading', { level: 1, name: 'Sự kiện của tôi' })).toBeInTheDocument()
  expect(within(screen.getByRole('list', { name: 'Danh sách sự kiện' })).getAllByRole('listitem')).toHaveLength(ME.events.length)
  expect(screen.queryByText('Hoá đơn mới')).toBeNull()
  expect(item).toHaveAttribute('aria-current', 'page')
})

test('an event in the ledger opens on the events page with its details', async () => {
  const ledger = await screen.findByRole('list', { name: 'Sự kiện đang theo dõi' })
  await userEvent.click(within(ledger).getByRole('button', { name: new RegExp(ON_SALE.title) }))
  expect(screen.getByTestId('where')).toHaveTextContent('/ban-to-chuc?muc=events')
  expect(await screen.findByRole('region', { name: `Chi tiết ${ON_SALE.title}` })).toBeInTheDocument()
})

test('leaving right after opening an event from the ledger cancels the pending scroll', async () => {
  const ledger = await screen.findByRole('list', { name: 'Sự kiện đang theo dõi' })
  fireEvent.click(within(ledger).getByRole('button', { name: new RegExp(ON_SALE.title) }))
  cleanup()
  const find = vi.spyOn(document, 'getElementById')
  await new Promise((r) => setTimeout(r, 80))
  expect(find).not.toHaveBeenCalledWith(`su-kien-${ON_SALE.id}`)
  find.mockRestore()
})

test('old ?loc= links still open the filtered event list', async () => {
  cleanup()
  setup({ route: '/ban-to-chuc?loc=sap-mo-ban' })
  expect(await screen.findByRole('heading', { level: 1, name: 'Sự kiện của tôi' })).toBeInTheDocument()
  expect(await screen.findByRole('tab', { name: 'Sắp mở bán (1)' })).toHaveAttribute('aria-selected', 'true')
})
