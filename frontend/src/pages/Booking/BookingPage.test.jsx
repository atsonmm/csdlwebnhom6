import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeBookingApi, renderPage } from '@/test/renderApp'
import BookingPage from './BookingPage'
import { resetMapCache } from '@/hooks/useMap'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const USER = { id: 1, name: 'Khách A', email: 'a@x.vn', phone: '0912345678', role: 'customer' }
const SEATS = fixture('event-seats')
const ZONES = fixture('event-zones')
const LIST = fixture('event-list-layout')
const AV_SEATS = fixture('availability-seats')
const listAvailability = { show: LIST.shows[0].id, tiers: LIST.tiers.map((t) => ({ id: t.id, remaining: t.remaining })) }
let posted = null
const HOLD = { id: 'TNHOLD0001', status: 'pending', expiresAt: '2099-01-01T00:15:00+07:00', serverNow: '2099-01-01T00:00:00+07:00' }
const CAU_HOI = ['/dat-ve/:orderId/cau-hoi', <div>TRANG CAU HOI</div>]

beforeEach(() => {
  posted = null
  api.mockReset()
  api.mockImplementation(fakeBookingApi({
    '/auth/me': { user: USER },
    '/orders': { orders: [] },
    '/orders/hold': (path, opts) => {
      posted = opts.body
      return { hold: HOLD }
    },
    [`/events/${SEATS.slug}`]: SEATS,
    [`/events/${SEATS.slug}/availability*`]: AV_SEATS,
    [`/maps/${SEATS.map}`]: fixture('map-seats'),
    [`/events/${ZONES.slug}`]: ZONES,
    [`/events/${ZONES.slug}/availability*`]: fixture('availability-zones'),
    [`/maps/${ZONES.map}`]: fixture('map-zones'),
    [`/events/${LIST.slug}`]: LIST,
    [`/events/${LIST.slug}/availability*`]: listAvailability,
    '/coupons/TICKETNOW88': fixture('coupon-TICKETNOW88'),
  }))
})

const open = (ev) => renderPage(<BookingPage />, { path: '/su-kien/:slug/dat-ve', route: `/su-kien/${ev.slug}/dat-ve`, also: [CAU_HOI] })

test('seat event: map from API, sold seats disabled, picking a seat enables checkout', async () => {
  const { container } = open(SEATS)
  await screen.findByRole('group', { name: /Sơ đồ ghế/ })
  await waitFor(() => expect(container.querySelectorAll('g[aria-label$="(đã bán)"]').length).toBe(AV_SEATS.unavailableSeats.length))
  expect(container.querySelectorAll('svg[role="group"] g[aria-label]').length).toBe(fixture('map-seats').seats.length)
  const free = [...container.querySelectorAll('g[aria-label]')].find((g) => !g.getAttribute('aria-label').endsWith('(đã bán)'))
  fireEvent.click(free)
  expect(await screen.findByRole('button', { name: 'Tiếp tục · 1 vé' })).toBeEnabled()
  expect(api).toHaveBeenCalledWith(`/maps/${SEATS.map}`)
})

test('zone event: zone map from API shows every zone', async () => {
  open(ZONES)
  await screen.findByRole('group', { name: /Sơ đồ/ })
  await waitFor(() => expect(screen.getAllByRole('button', { name: /vé$/ }).length).toBeGreaterThanOrEqual(fixture('map-zones').zones.length))
  expect(api).toHaveBeenCalledWith(`/maps/${ZONES.map}`)
})

/* ---------- Trạng thái bán chung (giai đoạn 2 · S2) ---------- */
function listVariant(over) {
  const ev = { ...LIST, slug: 'bien-the', ...over }
  api.mockImplementation(fakeBookingApi({
    '/auth/me': { user: USER },
    '/orders': { orders: [] },
    [`/events/${ev.slug}`]: ev,
    [`/events/${ev.slug}/availability*`]: { show: ev.shows[0].id, tiers: ev.tiers.map((t) => ({ id: t.id, remaining: 50 })) },
  }))
  return ev
}

const twoShows = (closedFirst) => {
  const s1 = LIST.shows[0]
  return [{ ...s1, closed: closedFirst }, { ...s1, id: 'suat-2', start: new Date(new Date(s1.start).getTime() + 86400000).toISOString(), closed: false }]
}

test('maxPerOrder from the API caps the counter', async () => {
  const ev = listVariant({ maxPerOrder: 4 })
  renderPage(<BookingPage />, { path: '/su-kien/:slug/dat-ve', route: `/su-kien/${ev.slug}/dat-ve` })
  const plus = await screen.findByRole('button', { name: `Thêm 1 vé ${ev.tiers[0].name}` })
  for (let i = 0; i < 6; i++) await userEvent.click(plus)
  expect(screen.getByRole('button', { name: 'Tiếp tục · 4 vé' })).toBeInTheDocument()
})

test('closed show cannot be picked; a closed show in the URL switches to the first open one', async () => {
  const ev = listVariant({ shows: twoShows(true) })
  renderPage(<BookingPage />, { path: '/su-kien/:slug/dat-ve', route: `/su-kien/${ev.slug}/dat-ve?suat=${ev.shows[0].id}` })
  const radios = await screen.findAllByRole('radio')
  expect(radios[0]).toBeDisabled()
  expect(radios[0]).toHaveTextContent('Đã diễn')
  expect(radios[1]).toHaveAttribute('aria-checked', 'true')
})

/* ---------- Sơ đồ ẢNH do BTC tải lên (chỉ để xem): khu đứng chọn khu, chỗ ngồi chọn ghế theo khu ---------- */
const MAP_IMG = '/api/uploads/' + 'c'.repeat(32) + '.png'

function standingImageMap() {
  const m = fixture('map-zones')
  return { id: m.id, kind: 'zones', name: m.name, imageUrl: MAP_IMG, groups: m.groups,
    zones: m.zones.map((z) => ({ ...z, shape: { type: 'none' } })) }
}

function seatedImageMap() {
  const m = fixture('map-seats')
  const zones = [...new Set(m.seats.map((x) => x.section))].map((sec) => {
    const seats = m.seats.filter((x) => x.section === sec)
    return { id: sec, label: `Khu ${sec}`, group: seats[0].group, cap: seats.length, text: [`Khu ${sec}`], shape: { type: 'grid' } }
  })
  return { id: m.id, kind: 'seats', name: m.name, imageUrl: MAP_IMG, groups: m.groups, zones, seats: m.seats }
}

function openWith(ev, availability, map) {
  resetMapCache() // cùng mã sơ đồ với các test vẽ tay ở trên → bỏ bản đã cache
  api.mockImplementation(fakeBookingApi({
    '/auth/me': { user: USER },
    '/orders': { orders: [] },
    [`/events/${ev.slug}`]: ev,
    [`/events/${ev.slug}/availability*`]: availability,
    [`/maps/${ev.map}`]: map,
  }))
  return open(ev)
}

test('standing image map: the organizer picture is view-only; pick a zone from the list', async () => {
  openWith(ZONES, fixture('availability-zones'), standingImageMap())
  expect(await screen.findByRole('img', { name: /Sơ đồ/ })).toHaveAttribute('src', MAP_IMG)
  expect(screen.queryByRole('group', { name: /Vùng chọn/ })).toBeNull()
  const nameB = ZONES.tiers.find((t) => t.id === 'fanzone-b').name
  await userEvent.click(await screen.findByRole('button', { name: `Chọn ${nameB}` }))
  expect(screen.getByRole('button', { name: `Chọn ${nameB}` })).toHaveAttribute('aria-pressed', 'true')
  const sold = ZONES.tiers.find((t) => t.id === 'svip-a').name
  expect(screen.getByRole('button', { name: `Chọn ${sold}` })).toBeDisabled() // hết vé
})

test('seated image map: pick a zone → its seat grid → pick a free seat; sold seats are disabled', async () => {
  openWith(SEATS, AV_SEATS, seatedImageMap())
  expect(await screen.findByRole('img', { name: /Sơ đồ/ })).toHaveAttribute('src', MAP_IMG)
  await userEvent.click(await screen.findByRole('button', { name: /^Chọn Khu B/ }))
  const grid = await screen.findByRole('group', { name: 'Ghế của Khu B' })
  const sold = within(grid).getByRole('button', { name: /Hàng M · Ghế 11/ })
  expect(sold).toBeDisabled()
  const free = within(grid).getAllByRole('button').find((b) => !b.disabled)
  await userEvent.click(free)
  expect(free).toHaveAttribute('aria-pressed', 'true')
  expect(await screen.findByRole('button', { name: 'Tiếp tục · 1 vé' })).toBeEnabled()
})

/* ---------- Sơ đồ vector gộp khu đứng + khu ngồi (0014) ---------- */
const MIXED = {
  ...ZONES, slug: 'su-kien-gop', layout: 'mixed', map: 'btc7-1',
  tiers: [
    { id: 'ga', name: 'GA Trái', price: 300000, perks: '', capacity: 50, remaining: 50, max: 10, group: 'ga', groupLabel: 'GA', color: '#3b7dd8', seated: false },
    { id: 'vip', name: 'VIP', price: 900000, perks: '', capacity: 2, remaining: 1, max: 4, group: 'vip', groupLabel: 'VIP', color: '#f2b705', seated: true },
  ],
}
const MIXED_MAP = {
  id: 'btc7-1', kind: 'mixed', name: 'Sân khấu Thử', format: 'vector', viewBox: '0 0 1000 600', rowLabels: [{ x: 440, y: 300, text: 'A', zone: 'khoi-a' }],
  decor: [{ kind: 'stage', shape: { type: 'poly', points: '400,20 600,20 600,80 400,80' }, text: ['SÂN KHẤU'], lx: 500, ly: 50 }],
  groups: { ga: { label: 'GA', color: '#3b7dd8', ink: false }, vip: { label: 'VIP', color: '#f2b705', ink: true } },
  zones: [
    { id: 'ga', label: 'GA Trái', group: 'ga', cap: 50, kind: 'standing', text: ['GA Trái'], shape: { type: 'poly', points: '100,100 300,100 300,250 100,250', lx: 200, ly: 175 } },
    { id: 'khoi-a', label: 'Khối A', group: 'vip', cap: 2, kind: 'seated', text: ['Khối A'], shape: { type: 'poly', points: '440,290 520,290 520,310 440,310', lx: 480, ly: 300, seatR: 8 } },
  ],
  seats: [
    { id: 'khoi-a-A1', x: 460, y: 300, row: 'A', num: 1, section: 'khoi-a', group: 'vip', label: 'Khối A · Hàng A · Ghế 1' },
    { id: 'khoi-a-A2', x: 480, y: 300, row: 'A', num: 2, section: 'khoi-a', group: 'vip', label: 'Khối A · Hàng A · Ghế 2' },
  ],
}

test('mixed vector map: standing zone by quantity, then a seat replaces it (one zone per order)', async () => {
  resetMapCache?.()
  const base = api.getMockImplementation()
  api.mockImplementation((path, opts) => {
    if (path === `/events/${MIXED.slug}`) return Promise.resolve(MIXED)
    if (path.startsWith(`/events/${MIXED.slug}/availability`)) return Promise.resolve({ show: MIXED.shows[0].id, tiers: [{ id: 'ga', remaining: 50 }, { id: 'vip', remaining: 1 }], unavailableSeats: ['khoi-a-A2'] })
    if (path === '/maps/btc7-1') return Promise.resolve(MIXED_MAP)
    return base(path, opts)
  })
  open(MIXED)
  await userEvent.click(await screen.findByRole('button', { name: /^GA Trái, 300\.000/ }))
  const dialog = await screen.findByRole('dialog', { name: 'Khu GA Trái' })
  expect(within(dialog).getByRole('button', { name: /Vui lòng chọn vé/ })).toBeDisabled()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Thêm 1 vé GA Trái' }))
  expect(within(dialog).getByRole('button', { name: /^Tiếp tục · 300\.000/ })).toBeEnabled()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Chọn khu vực khác' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /^Khối A, 900\.000.*còn 1 ghế/ }))
  expect(await screen.findByRole('button', { name: 'Khối A · Hàng A · Ghế 2 (đã bán)' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Khối A · Hàng A · Ghế 1' }))
  // bấm ghế → thanh trên sơ đồ hiện mã ghế + giá (không ghi số / chữ hàng lên sơ đồ)
  expect(screen.getByRole('status')).toHaveTextContent(/Ghế A-1.*900\.000.*Đã chọn/)
  expect(screen.getByRole('group', { name: 'Sơ đồ Sân khấu Thử' }).querySelectorAll('text')).toHaveLength(2) // chỉ SÂN KHẤU + khu đứng
  // bước chọn vé toàn màn hình: cột phải liệt kê vé đã chọn, bỏ được từng dòng
  const picker = screen.getByRole('region', { name: 'Chọn vé' })
  expect(within(picker).getByRole('link', { name: /Trở về/ })).toBeInTheDocument()
  expect(within(picker).getAllByText('Ghế A-1')).toHaveLength(2) // thanh trên sơ đồ + dòng vé đã chọn (số ghế ngắn A-1)
  expect(within(picker).queryByRole('button', { name: 'Bỏ vé GA Trái' })).toBeNull() // chọn ghế VIP thay vé khu đứng
  expect(within(picker).getByRole('button', { name: 'Bỏ vé VIP' })).toBeInTheDocument()
  await userEvent.click(await screen.findByRole('button', { name: 'Tiếp tục · 1 vé' }))
  expect(await screen.findByText('TRANG CAU HOI')).toBeInTheDocument() // đã giữ chỗ và sang bước Bảng câu hỏi
  expect(posted).toMatchObject({ slug: 'su-kien-gop', seats: ['khoi-a-A1'] })
  expect(posted.items ?? []).toEqual([])
})

test('vector map has zoom in / reset / zoom out buttons', async () => {
  const base = api.getMockImplementation()
  api.mockImplementation((path, opts) => {
    if (path === `/events/${MIXED.slug}`) return Promise.resolve(MIXED)
    if (path.startsWith(`/events/${MIXED.slug}/availability`)) return Promise.resolve({ show: MIXED.shows[0].id, tiers: [{ id: 'ga', remaining: 50 }, { id: 'vip', remaining: 1 }], unavailableSeats: [] })
    if (path === '/maps/btc7-1') return Promise.resolve(MIXED_MAP)
    return base(path, opts)
  })
  open(MIXED)
  const zoomIn = await screen.findByRole('button', { name: 'Phóng to sơ đồ' })
  const zoomOut = screen.getByRole('button', { name: 'Thu nhỏ sơ đồ' })
  const reset = screen.getByRole('button', { name: 'Về lại ban đầu' })
  const width = () => Number(screen.getByRole('group', { name: 'Sơ đồ Sân khấu Thử' }).getAttribute('viewBox').split(' ')[2])
  expect(zoomOut).toBeDisabled()
  expect(reset).toBeDisabled()
  expect(width()).toBe(1000)
  await userEvent.click(zoomIn)
  await waitFor(() => expect(width()).toBeCloseTo(1000 / 1.5, 0))
  await userEvent.click(zoomIn)
  await waitFor(() => expect(width()).toBeCloseTo(1000 / 2.25, 0))
  expect(screen.getByText('225%')).toBeInTheDocument()
  // phóng đủ gần → bấm thẳng vào ghế, không cần bấm khu trước
  await userEvent.click(screen.getByRole('button', { name: 'Khối A · Hàng A · Ghế 1' }))
  expect(screen.getByRole('status')).toHaveTextContent(/Ghế A-1.*900\.000.*Đã chọn/)
  await userEvent.click(zoomOut)
  await waitFor(() => expect(width()).toBeCloseTo(1000 / 1.5, 0))
  await userEvent.click(reset)
  await waitFor(() => expect(width()).toBe(1000))
  expect(zoomOut).toBeDisabled()
})

test('drag pans the map; a drag is not a click', async () => {
  const base = api.getMockImplementation()
  api.mockImplementation((path, opts) => {
    if (path === `/events/${MIXED.slug}`) return Promise.resolve(MIXED)
    if (path.startsWith(`/events/${MIXED.slug}/availability`)) return Promise.resolve({ show: MIXED.shows[0].id, tiers: [{ id: 'ga', remaining: 50 }, { id: 'vip', remaining: 1 }], unavailableSeats: [] })
    if (path === '/maps/btc7-1') return Promise.resolve(MIXED_MAP)
    return base(path, opts)
  })
  open(MIXED)
  const zoomIn = await screen.findByRole('button', { name: 'Phóng to sơ đồ' })
  const svg = screen.getByRole('group', { name: 'Sơ đồ Sân khấu Thử' })
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 600 })
  await userEvent.click(zoomIn)
  await waitFor(() => expect(Number(svg.getAttribute('viewBox').split(' ')[2])).toBeCloseTo(666.7, 0))
  const before = svg.getAttribute('viewBox').split(' ').map(Number)
  const ga = screen.getByRole('button', { name: /^GA Trái/ })
  fireEvent.pointerDown(ga, { pointerId: 1, clientX: 500, clientY: 300, button: 0 })
  fireEvent.pointerMove(svg, { pointerId: 1, clientX: 400, clientY: 250 })
  fireEvent.pointerUp(svg, { pointerId: 1, clientX: 400, clientY: 250 })
  fireEvent.click(ga)
  const after = svg.getAttribute('viewBox').split(' ').map(Number)
  expect(after[0]).toBeCloseTo(before[0] + 100 * (before[2] / 1000), 0) // kéo sang trái 100px → nhìn sang phải
  expect(after[1]).toBeCloseTo(before[1] + 50 * (before[2] / 1000), 0)
  expect(screen.queryAllByRole('button', { name: 'Thêm 1 vé GA Trái' })).toHaveLength(0) // kéo xong không tính là bấm khu
})

test('zone dialog: pick quantity, "Tiếp tục · giá" holds the seats and goes to the questions; Esc closes', async () => {
  const base = api.getMockImplementation()
  api.mockImplementation((path, opts) => {
    if (path === `/events/${MIXED.slug}`) return Promise.resolve(MIXED)
    if (path.startsWith(`/events/${MIXED.slug}/availability`)) return Promise.resolve({ show: MIXED.shows[0].id, tiers: [{ id: 'ga', remaining: 50 }, { id: 'vip', remaining: 1 }], unavailableSeats: [] })
    if (path === '/maps/btc7-1') return Promise.resolve(MIXED_MAP)
    return base(path, opts)
  })
  open(MIXED)
  const zone = await screen.findByRole('button', { name: /^GA Trái, 300\.000/ })
  await userEvent.click(zone)
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  await userEvent.click(zone)
  const dialog = await screen.findByRole('dialog', { name: 'Khu GA Trái' })
  const plus = within(dialog).getByRole('button', { name: 'Thêm 1 vé GA Trái' })
  await userEvent.click(plus)
  await userEvent.click(plus)
  expect(within(dialog).getByText('2 × 300.000 ₫')).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('button', { name: /^Tiếp tục · 600\.000/ }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(await screen.findByText('TRANG CAU HOI')).toBeInTheDocument()
  expect(posted.items).toEqual([{ tierId: 'ga', qty: 2 }])
})

test('zone dialog shows age limit, perks and policy of the tier', async () => {
  const tiers = MIXED.tiers.map((t) => (t.id === 'ga' ? { ...t, minAge: 16, perks: '- 01 vé vào cổng\n- Vòng tay', policy: 'Không hoàn vé.' } : t))
  const base = api.getMockImplementation()
  api.mockImplementation((path, opts) => {
    if (path === `/events/${MIXED.slug}`) return Promise.resolve({ ...MIXED, tiers })
    if (path.startsWith(`/events/${MIXED.slug}/availability`)) return Promise.resolve({ show: MIXED.shows[0].id, tiers: [{ id: 'ga', remaining: 50 }, { id: 'vip', remaining: 1 }], unavailableSeats: [] })
    if (path === '/maps/btc7-1') return Promise.resolve(MIXED_MAP)
    return base(path, opts)
  })
  open(MIXED)
  await userEvent.click(await screen.findByRole('button', { name: /^GA Trái, 300\.000/ }))
  const dialog = await screen.findByRole('dialog', { name: 'Khu GA Trái' })
  expect(within(dialog).getByText(/Khu vực dành cho người tham dự từ 16 tuổi/)).toBeInTheDocument()
  expect(within(dialog).getByText(/01 vé vào cổng/)).toBeInTheDocument()
  expect(within(dialog).getByText('Không hoàn vé.')).toBeInTheDocument()
})

/* ---------- Đơn giữ chỗ cũ: hộp thoại "Đơn hàng chưa hoàn thành" ---------- */
const OLD_HOLD = { ...HOLD, banner: '/uploads/banner.jpg', items: [{ tierId: 'vip', name: 'VIP-5', price: 3000000, qty: 1 }], seats: [] }

function withActiveHold(hold) {
  let cancelled = false
  api.mockImplementation(fakeBookingApi({
    '/auth/me': { user: USER },
    '/orders': { orders: [] },
    '/orders/hold/active*': () => ({ hold: cancelled ? null : hold }),
    [`/orders/${OLD_HOLD.id}/hold`]: (path, opts) => {
      if (opts.method === 'DELETE') cancelled = true
      return {}
    },
    [`/events/${LIST.slug}`]: LIST,
    [`/events/${LIST.slug}/availability*`]: listAvailability,
  }))
}

test('old unpaid hold: dialog lists the items with a live timer and a red countdown strip', async () => {
  withActiveHold(OLD_HOLD)
  open(LIST)
  const dialog = await screen.findByRole('dialog', { name: 'Đơn hàng chưa hoàn thành' })
  expect(within(dialog).getByText('1 x VIP-5')).toBeInTheDocument()
  expect(within(dialog).getByRole('button', { name: /Quay lại đơn cũ \(\d\d:\d\d\)/ })).toBeInTheDocument()
  const strip = screen.getByRole('timer', { name: 'Thời gian còn lại' }).closest('div')
  expect(strip.querySelector('img')).toHaveAttribute('src', '/uploads/banner.jpg') // nền thanh đếm ngược = banner sự kiện
  expect(api).toHaveBeenCalledWith(`/orders/hold/active?slug=${encodeURIComponent(LIST.slug)}`)
})

test('old hold: "Quay lại đơn cũ" resumes the question page of that order', async () => {
  withActiveHold(OLD_HOLD)
  open(LIST)
  await userEvent.click(await screen.findByRole('button', { name: /Quay lại đơn cũ/ }))
  expect(await screen.findByText('TRANG CAU HOI')).toBeInTheDocument()
})

test('old hold: "Hủy đơn, Mua vé mới" releases the hold, closes the dialog and reloads stock', async () => {
  withActiveHold(OLD_HOLD)
  open(LIST)
  const before = () => api.mock.calls.filter(([p]) => String(p).startsWith(`/events/${LIST.slug}/availability`)).length
  await userEvent.click(await screen.findByRole('button', { name: 'Hủy đơn, Mua vé mới' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Đơn hàng chưa hoàn thành' })).toBeNull())
  expect(api).toHaveBeenCalledWith(`/orders/${OLD_HOLD.id}/hold`, expect.objectContaining({ method: 'DELETE' }))
  expect(screen.queryByRole('timer', { name: 'Thời gian còn lại' })).toBeNull()
  expect(before()).toBeGreaterThanOrEqual(2) // Booking dựng lại → gọi lại availability
})

test('no old hold: no dialog and no countdown strip', async () => {
  api.mockImplementation(fakeBookingApi({
    '/auth/me': { user: USER },
    '/orders/hold/active*': { hold: null },
    [`/events/${LIST.slug}`]: LIST,
    [`/events/${LIST.slug}/availability*`]: listAvailability,
  }))
  open(LIST)
  await screen.findByRole('button', { name: /Vui lòng chọn vé|Tiếp tục/ })
  expect(screen.queryByRole('dialog', { name: 'Đơn hàng chưa hoàn thành' })).toBeNull()
  expect(screen.queryByRole('timer', { name: 'Thời gian còn lại' })).toBeNull()
})

/* ---------- Sơ đồ khu kiểu cũ (không phải vector) cũng dùng hộp thoại như sơ đồ mới ---------- */
test('old zone map: clicking a zone opens the dialog; the continue button turns green once a ticket is picked', async () => {
  openWith(ZONES, fixture('availability-zones'), fixture('map-zones'))
  const map = await screen.findByRole('group', { name: /^Sơ đồ/ })
  await waitFor(() => expect(map.querySelector('g[role="button"][aria-disabled="false"]')).not.toBeNull())
  expect(screen.queryByRole('dialog')).toBeNull()
  await userEvent.click(map.querySelector('g[role="button"][aria-disabled="false"]'))
  const dialog = await screen.findByRole('dialog', { name: /^Khu / })
  const idle = within(dialog).getByRole('button', { name: 'Vui lòng chọn vé' })
  expect(idle).toBeDisabled()
  expect(idle).not.toHaveClass('bg-ok')
  await userEvent.click(within(dialog).getByRole('button', { name: /^Thêm 1 vé/ }))
  const go = within(dialog).getByRole('button', { name: /^Tiếp tục · / })
  expect(go).toBeEnabled()
  expect(go).toHaveClass('bg-ok', 'text-bg')
})

test('old zone map: clicking a price opens the dialog of the first zone still on sale', async () => {
  openWith(ZONES, fixture('availability-zones'), fixture('map-zones'))
  const prices = (await screen.findByRole('heading', { name: 'Giá vé' })).closest('section')
  await waitFor(() => expect(within(prices).getAllByRole('button').some((b) => !b.disabled)).toBe(true))
  await userEvent.click(within(prices).getAllByRole('button').find((b) => !b.disabled))
  expect(await screen.findByRole('dialog', { name: /^Khu / })).toBeInTheDocument()
})
