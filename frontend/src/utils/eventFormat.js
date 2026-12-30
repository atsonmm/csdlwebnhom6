/* ==========================================================================
   ĐỊNH DẠNG SỰ KIỆN (thuần, không chứa dữ liệu)
   Dữ liệu sự kiện lấy từ API FastAPI / PostgreSQL; file này chỉ:
   - dựng đường dẫn, định dạng ngày giờ, gom bảng giá
   - reviveEvent: JSON của API → object sự kiện (ngày giờ là Date) như các trang đang dùng
   ========================================================================== */
import { toTicketCard } from './cards.js'
import { normalizeVi } from './utils.js'
import i18n from '@/i18n'

/* ---------- Đường dẫn ---------- */
export const slugify = (s = '') =>
  normalizeVi(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

/** Đường dẫn theo slug do API trả về (sự kiện của Ban tổ chức có thể có hậu tố -2, -3…) */
export const slugPath = (slug) => `/su-kien/${slug}`
/** Đường dẫn dựng từ tên — chỉ dùng khi không có slug */
export const eventPath = (title) => slugPath(slugify(title))
export const bookingPath = (slug, showId) => `/su-kien/${slug}/dat-ve${showId ? `?suat=${showId}` : ''}`

const pad = (n) => String(n).padStart(2, '0')

/** Mã suất diễn từ thời điểm bắt đầu: "20261115-1900" */
export function showIdOf(d) {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
}

/** Gom hạng vé theo nhóm giá (vd. CAT 1A + CAT 1B → CAT 1) để hiển thị bảng giá */
export function priceGroups(tiers) {
  const m = new Map()
  for (const t of tiers) {
    const key = t.group || t.id
    const g = m.get(key) || { id: key, label: t.groupLabel || t.name, color: t.color, price: t.price, remaining: 0, zones: [], perks: t.perks }
    g.remaining += t.remaining
    g.zones.push(t.name)
    g.price = Math.min(g.price, t.price)
    m.set(key, g)
  }
  return [...m.values()].sort((a, b) => b.price - a.price)
}

export const LAYOUT_LABEL = { zones: 'Chọn khu vực trên sơ đồ', seats: 'Chọn ghế trên sơ đồ', mixed: 'Chọn khu hoặc ghế trên sơ đồ', list: 'Chọn loại vé' }

/* ---------- Định dạng ngày ---------- */
const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy']
export const formatEventDate = (d) =>
  i18n.language === 'en'
    ? d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : `${WEEKDAYS[d.getDay()]}, ${d.getDate()} tháng ${d.getMonth() + 1}, ${d.getFullYear()}`
export const formatShortDate = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`

/** "19:00 – 23:00, Chủ nhật, 15 tháng 11, 2026" */
export const formatShow = (show) => `${show.startTime} – ${show.endTime}, ${formatEventDate(show.start)}`

/* ---------- JSON của API → object sự kiện ---------- */
const toDate = (iso) => (iso ? new Date(iso) : null)

/** Chi tiết sự kiện từ GET /api/events/{slug}: đổi chuỗi ISO thành Date; related → props của TicketCard */
export function reviveEvent(api) {
  return {
    ...api,
    start: toDate(api.start),
    saleOpensAt: toDate(api.saleOpensAt),
    saleEndsAt: toDate(api.saleEndsAt), // giờ đóng bán (wizard, migration 0009); null = bán tới giờ diễn
    shows: api.shows.map((s) => ({ ...s, start: toDate(s.start) })),
    related: (api.related || []).map(toTicketCard),
  }
}

const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm || '').split(':').map(Number)
  return h * 60 + m
}
/** Đơn / suất đã KẾT THÚC chưa (tính tới giờ kết thúc, không phải giờ bắt đầu; diễn qua nửa đêm vẫn đúng) */
export const isOver = ({ start, startTime, endTime }, now = Date.now()) => {
  const length = (toMinutes(endTime) - toMinutes(startTime) + 1440) % 1440 || 0
  return new Date(start).getTime() + length * 60000 <= now
}
