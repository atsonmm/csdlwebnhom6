import { renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { useEvent } from '@/hooks/useEvent'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'
import EventPage from './EventPage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const ZONES = fixture('event-zones')
const ORG = fixture('org-event-public')
// ngày diễn trong dữ liệu mẫu là cố định, test nào cần sự kiện chưa diễn thì dùng mốc này
const LATER = new Date(Date.now() + 30 * 86_400_000).toISOString()

beforeEach(() => {
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    [`/events/${ZONES.slug}`]: ZONES,
    [`/events/${ZONES.slug}/availability*`]: fixture('availability-zones'),
    [`/events/${ORG.slug}`]: ORG,
    [`/events/${ORG.slug}/availability*`]: { show: ORG.shows[0].id, tiers: ORG.tiers.map((t) => ({ id: t.id, remaining: t.remaining })) },
    '/events/wizard-co-anh': WIZARD,
    '/events/wizard-co-anh/availability*': { show: ORG.shows[0].id, tiers: ORG.tiers.map((t) => ({ id: t.id, remaining: t.remaining })) },
  }))
})

const BANNER = '/api/uploads/' + 'b'.repeat(32) + '.png'
const WIZARD = { ...ORG, slug: 'wizard-co-anh', bannerUrl: BANNER, posterUrl: null, isOnline: true, venue: 'Zoom',
  terms: 'Không hoàn vé.' + String.fromCharCode(10, 10) + 'Mang CCCD.', saleEndsAt: null }

test('shows the uploaded banner, an "Online" place and the organizer terms', async () => {
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: '/su-kien/wizard-co-anh' })
  expect(await screen.findByRole('img', { name: `Banner ${ORG.title}` })).toHaveAttribute('src', BANNER)
  expect(screen.getByText('Sự kiện Online')).toBeInTheDocument()
  const terms = screen.getByRole('region', { name: 'Điều khoản' })
  expect(terms).toHaveTextContent('Không hoàn vé.')
  expect(terms).toHaveTextContent('Mang CCCD.')
})

test('sub-navigation has no "Điều khoản" item even when the event has terms', async () => {
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: '/su-kien/wizard-co-anh' })
  await screen.findByRole('button', { name: 'Ban tổ chức' })
  expect(screen.getByRole('region', { name: 'Điều khoản' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Điều khoản' })).toBeNull()
})

test('place: map and directions to the address; an online event has neither', async () => {
  const { unmount } = renderPage(<EventPage />, { path: '/su-kien/:slug', route: `/su-kien/${ZONES.slug}` })
  const links = await screen.findAllByRole('link', { name: 'Chỉ đường' })
  expect(links).toHaveLength(2) // đầu trang và khu Địa điểm
  for (const a of links) {
    expect(new URL(a.href).searchParams.get('destination')).toBe(ZONES.address)
    expect(a).toHaveAttribute('target', '_blank')
  }
  expect(new URL(screen.getByTitle(`Bản đồ ${ZONES.venue}`).src).searchParams.get('q')).toBe(ZONES.address)
  expect(screen.getByRole('button', { name: 'Địa điểm' })).toBeInTheDocument()
  unmount()

  renderPage(<EventPage />, { path: '/su-kien/:slug', route: '/su-kien/wizard-co-anh' })
  await screen.findByText('Sự kiện Online')
  expect(screen.queryByRole('link', { name: 'Chỉ đường' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Địa điểm' })).toBeNull()
  expect(document.querySelector('iframe')).toBeNull()
})

test('useEvent: loading → event with Date fields', async () => {
  const { result } = renderHook(() => useEvent(ZONES.slug))
  expect(result.current).toMatchObject({ event: null, loading: true, error: null })
  await waitFor(() => expect(result.current.loading).toBe(false))
  expect(result.current.event.title).toBe(ZONES.title)
  expect(result.current.event.start).toBeInstanceOf(Date)
  expect(api).toHaveBeenCalledWith(`/events/${ZONES.slug}`)
})

test('useEvent: unknown slug → event null (not loading)', async () => {
  const { result } = renderHook(() => useEvent('khong-co'))
  await waitFor(() => expect(result.current.loading).toBe(false))
  expect(result.current.event).toBeNull()
})

test('EventPage renders the API event and its related events (links by slug)', async () => {
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: `/su-kien/${ZONES.slug}` })
  expect((await screen.findAllByText(ZONES.title)).length).toBeGreaterThan(0)
  const rel = ZONES.related[0]
  const link = (await screen.findAllByText(rel.title))[0].closest('a')
  expect(link).toHaveAttribute('href', `/su-kien/${rel.slug}`)
})

test('EventPage works for an organizer event (no map, suffix-free slug from API)', async () => {
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: `/su-kien/${ORG.slug}` })
  expect((await screen.findAllByText(ORG.title)).length).toBeGreaterThan(0)
  expect(screen.getAllByText(ORG.organizer.name).length).toBeGreaterThan(0)
})

test('EventPage: unknown slug shows 404 page', async () => {
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: '/su-kien/khong-co' })
  expect(await screen.findByText('LỖI 404')).toBeInTheDocument()
})

test('EventPage: a network or server error is not shown as 404, and retrying loads the event', async () => {
  const ok = api.getMockImplementation()
  let down = true
  api.mockImplementation(async (path, opts) => {
    if (down && path === `/events/${ORG.slug}`) throw Object.assign(new Error('Không kết nối được máy chủ'), { status: 0 })
    return ok(path, opts)
  })
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: `/su-kien/${ORG.slug}` })
  expect(await screen.findByRole('alert')).toHaveTextContent('Chưa tải được sự kiện')
  expect(screen.queryByText('LỖI 404')).toBeNull()
  down = false
  await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect((await screen.findAllByText(ORG.title)).length).toBeGreaterThan(0)
})

/* ---------- Trạng thái bán chung (giai đoạn 2 · S2) ---------- */
function twoShowEvent({ firstClosed = false, soldOut = false } = {}) {
  const s1 = { ...ORG.shows[0], start: LATER }
  const d2 = new Date(new Date(s1.start).getTime() + 86400000).toISOString()
  return {
    ...ORG,
    slug: 'hai-suat',
    maxPerOrder: 10,
    soldOut,
    shows: [{ ...s1, start: firstClosed ? new Date(Date.now() - 864e5).toISOString() : s1.start, closed: firstClosed }, { ...s1, id: 'suat-2', start: d2, closed: false }],
  }
}

function serve(ev, remaining) {
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    [`/events/${ev.slug}`]: ev,
    [`/events/${ev.slug}/availability*`]: { show: 'x', tiers: ev.tiers.map((t) => ({ id: t.id, remaining })) },
  }))
}

test('two shows, first sold out → still buyable (soldOut comes from the API)', async () => {
  const ev = twoShowEvent()
  serve(ev, 0)
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: `/su-kien/${ev.slug}` })
  await screen.findAllByText(ev.title)
  await waitFor(() => expect(api).toHaveBeenCalledWith(expect.stringContaining('/availability')))
  expect(screen.queryByText('Đã bán hết vé')).not.toBeInTheDocument()
  for (const b of screen.getAllByRole('button', { name: 'Mua vé ngay' })) expect(b).toBeEnabled()
})

test('API soldOut → hero says sold out', async () => {
  const ev = twoShowEvent({ soldOut: true })
  serve(ev, 3)
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: `/su-kien/${ev.slug}` })
  expect(await screen.findByRole('button', { name: 'Đã bán hết vé' })).toBeDisabled()
})

test('closed show is marked as played and its stock is not used', async () => {
  const ev = twoShowEvent({ firstClosed: true })
  serve(ev, 5)
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: `/su-kien/${ev.slug}` })
  expect(await screen.findByText('ĐÃ DIỄN')).toBeInTheDocument()
  await waitFor(() => expect(api).toHaveBeenCalledWith(`/events/${ev.slug}/availability?show=suat-2`))
})

test('after the sale end time the buy buttons are disabled and read "Đã đóng bán vé"', async () => {
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/events/da-dong-ban': { ...ORG, slug: 'da-dong-ban', start: LATER, shows: [{ ...ORG.shows[0], start: LATER }],
      saleEndsAt: new Date(Date.now() - 60000).toISOString() },
    '/events/da-dong-ban/availability*': { show: ORG.shows[0].id, tiers: ORG.tiers.map((t) => ({ id: t.id, remaining: t.remaining })) },
  }))
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: '/su-kien/da-dong-ban' })
  const buttons = await screen.findAllByRole('button', { name: 'Đã đóng bán vé' })
  expect(buttons.length).toBeGreaterThan(0)
  for (const b of buttons) expect(b).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Mua vé ngay' })).toBeNull()
})

test('before the sale end time buying is still possible', async () => {
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/events/con-ban': { ...ORG, slug: 'con-ban', start: LATER, shows: [{ ...ORG.shows[0], start: LATER }],
      saleEndsAt: new Date(Date.now() + 864e5).toISOString() },
    '/events/con-ban/availability*': { show: ORG.shows[0].id, tiers: ORG.tiers.map((t) => ({ id: t.id, remaining: t.remaining })) },
  }))
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: '/su-kien/con-ban' })
  expect((await screen.findAllByRole('button', { name: 'Mua vé ngay' }))[0]).toBeEnabled()
  expect(screen.queryByRole('button', { name: 'Đã đóng bán vé' })).toBeNull()
})

test('organizer section shows the uploaded logo', async () => {
  const LOGO = '/api/uploads/' + 'e'.repeat(32) + '.png'
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/events/co-logo': { ...ORG, slug: 'co-logo', organizer: { ...ORG.organizer, logoUrl: LOGO } },
    '/events/co-logo/availability*': { show: ORG.shows[0].id, tiers: ORG.tiers.map((t) => ({ id: t.id, remaining: t.remaining })) },
  }))
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: '/su-kien/co-logo' })
  expect(await screen.findByRole('img', { name: `Logo ${ORG.organizer.name}` })).toHaveAttribute('src', LOGO)
})

test('"Mua vé ngay" goes straight to choosing tickets, with no terms dialog in between', async () => {
  const base = api.getMockImplementation()
  const later = new Date(Date.now() + 30 * 86_400_000).toISOString()
  api.mockImplementation((path, opts = {}) => {
    if (path === '/auth/me') return Promise.resolve({ user: { id: 1, name: 'A', email: 'a@x.vn', phone: '', role: 'customer' } })
    if (path === '/events/wizard-co-anh') return Promise.resolve({ ...WIZARD, status: 'on-sale', soldOut: false, start: later, shows: [{ ...WIZARD.shows[0], start: later, soldOut: false }] })
    return base(path, opts)
  })
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: '/su-kien/wizard-co-anh', also: [['/su-kien/:slug/dat-ve', <div>TRANG CHON VE</div>]] })
  await userEvent.click((await screen.findAllByRole('button', { name: 'Mua vé ngay' }))[0])
  expect(await screen.findByText('TRANG CHON VE')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()
})

/* ---------- Soát giao diện 30/12 ---------- */
const at = (h) => new Date(Date.now() + h * 3_600_000)
const hm = (d) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }).format(d)
const oneShow = (from, to) => ({ ...ORG, slug: 'mot-suat', soldOut: true, saleEndsAt: null, resaleCount: 2,
  shows: [{ ...ORG.shows[0], start: at(from).toISOString(), startTime: hm(at(from)), endTime: hm(at(to)), closed: true }] })

test('a show that has started but not finished is "in progress", not "past"', async () => {
  serve(oneShow(-1, 2), 0)
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: '/su-kien/mot-suat' })
  expect(await screen.findByText('ĐANG DIỄN')).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Đã đóng bán vé' }).length).toBeGreaterThan(0)
  expect(screen.queryByText('Sự kiện đã diễn ra')).toBeNull()
})

test('once the show is over the page says it has taken place', async () => {
  serve(oneShow(-5, -2), 0)
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: '/su-kien/mot-suat' })
  expect(await screen.findByText('Sự kiện đã diễn ra')).toBeInTheDocument()
  expect(screen.getByText('ĐÃ DIỄN')).toBeInTheDocument()
})

test('the resale count at the top links to the resale page', async () => {
  serve(oneShow(24, 27), 5)
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: '/su-kien/mot-suat' })
  expect(await screen.findByRole('link', { name: '2 vé bán lại' })).toHaveAttribute('href', '/su-kien/mot-suat/ban-lai')
})

test('when copying the discount code fails, the page does not claim it was copied', async () => {
  serve(ORG, 5)
  const user = userEvent.setup()
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('blocked'))
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: `/su-kien/${ORG.slug}` })
  await user.click(await screen.findByRole('button', { name: /TICKETNOW88/ }))
  expect(await screen.findByText('Không sao chép được, hãy tự nhập mã TICKETNOW88 khi thanh toán')).toBeInTheDocument()
  expect(screen.queryByText('Đã chép ✓')).toBeNull()
})

test('the discount box states the conditions the server really checks, and not "only when paying by QR"', async () => {
  serve(ORG, 5)
  renderPage(<EventPage />, { path: '/su-kien/:slug', route: `/su-kien/${ORG.slug}` })
  expect(await screen.findByText('Giảm 50.000 ₫')).toBeInTheDocument()
  expect(screen.getByText('Cho đơn từ 500.000 ₫. Nhập mã ở bước thanh toán.')).toBeInTheDocument()
  const terms = screen.getByRole('list', { name: 'Điều kiện dùng mã' })
  expect(terms).toHaveTextContent('Mỗi tài khoản dùng mã này một lần, mỗi đơn chỉ dùng được một mã.')
  expect(terms).toHaveTextContent('Không áp dụng cho vé bán lại')
  expect(screen.queryByText(/khi quét QR/)).toBeNull()
})
