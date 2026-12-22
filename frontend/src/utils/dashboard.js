/* ==========================================================================
   DASHBOARD BAN TỔ CHỨC — hàm thuần: lọc theo trạng thái bán, đếm, con dấu
   phase do máy chủ tính: pending | rejected | cancelled | upcoming-sale | on-sale | closed | ended
   Nhãn phase khai báo ở lib/status.js (dùng chung 3 giao diện), re-export ở đây
   ========================================================================== */
import { STATUS } from './status'

export { STATUS }

/** Các tab lọc (giá trị ?loc= trên URL) */
export const FILTERS = [
  { id: 'tat-ca', label: 'Tất cả', phases: null },
  { id: 'dang-ban', label: 'Đang bán', phases: ['on-sale'] },
  { id: 'sap-mo-ban', label: 'Sắp mở bán', phases: ['upcoming-sale'] },
  { id: 'cho-duyet', label: 'Chờ duyệt', phases: ['pending', 'rejected'] },
  { id: 'da-dien', label: 'Đã diễn', phases: ['closed', 'ended'] },
  { id: 'da-huy', label: 'Đã huỷ', phases: ['cancelled'] },
]
const BY_ID = Object.fromEntries(FILTERS.map((f) => [f.id, f]))

/** ?loc= lạ / trống → 'tat-ca' */
export const normalizeLoc = (loc) => (BY_ID[loc] ? loc : 'tat-ca')

export function filterEvents(events, loc) {
  const f = BY_ID[normalizeLoc(loc)]
  return f.phases ? events.filter((e) => f.phases.includes(e.phase)) : events
}

export function countByFilter(events) {
  return Object.fromEntries(FILTERS.map((f) => [f.id, filterEvents(events, f.id).length]))
}

const pad = (n) => String(n).padStart(2, '0')

/** Chữ trên con dấu; "Sắp mở bán · 20/11 10:00" kèm giờ mở bán */
export function stamp(ev) {
  if (ev.phase === 'cancelled' && ev.cancelledBy === 'admin') return 'Sàn đã gỡ'
  const base = (STATUS[ev.phase] || STATUS.pending).label
  if (ev.phase !== 'upcoming-sale' || !ev.saleOpensAt) return base
  const d = new Date(ev.saleOpensAt)
  return `${base} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Phí sàn (%) — khớp FEE_RATE của máy chủ */
export const FEE_RATE = 5
