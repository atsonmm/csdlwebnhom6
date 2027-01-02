import { categories } from '@/constants/navigation'

/* ==========================================================================
   Bộ lọc trang danh sách sự kiện — nằm hết trên địa chỉ nên F5, Back và gửi link đều giữ nguyên.
   /su-kien?danh-muc=nhac-song&ngay=cuoi-tuan&gia=duoi-200&thanh-pho=Hà+Nội&trang-thai=dang-ban
   ========================================================================== */
export const DAYS = [
  { id: 'hom-nay', label: 'Hôm nay' },
  { id: 'cuoi-tuan', label: 'Cuối tuần này' },
  { id: 'thang-nay', label: 'Tháng này' },
  { id: 'tu-chon', label: 'Tự chọn ngày' },
]
export const PRICES = [
  { id: 'duoi-200', label: 'Dưới 200K', min: 0, max: 200_000 },
  { id: '200-500', label: '200K – 500K', min: 200_000, max: 500_000 },
  { id: '500-1000', label: '500K – 1 triệu', min: 500_000, max: 1_000_000 },
  { id: 'tu-1000', label: 'Từ 1 triệu', min: 1_000_000, max: Infinity },
]
export const STATUSES = [
  { id: 'dang-ban', label: 'Đang bán', states: ['on-sale', 'new', 'low'] },
  { id: 'sap-mo', label: 'Sắp mở bán', states: ['coming'] },
  { id: 'het-ve', label: 'Hết vé / đóng bán', states: ['sold-out', 'closed'] },
  { id: 'da-dien', label: 'Đã diễn ra', states: ['ended'] },
]

/** id '' = mặc định, không ghi lên địa chỉ */
export const SORTS = [
  { id: '', label: 'Sắp diễn ra trước' },
  { id: 'muon-nhat', label: 'Diễn ra muộn nhất trước' },
  { id: 'gia-tang', label: 'Giá thấp → cao' },
  { id: 'gia-giam', label: 'Giá cao → thấp' },
]

/** Số sự kiện hiện thêm mỗi lần bấm "Xem thêm"; ?trang=2 = đang hiện 2 lần như vậy */
export const PAGE_SIZE = 12

const PARAM = { category: 'danh-muc', query: 'q', day: 'ngay', from: 'tu', to: 'den', price: 'gia', city: 'thanh-pho', status: 'trang-thai', sort: 'sap-xep', page: 'trang' }

/** Bộ lọc → địa chỉ trang danh sách; không lọc gì → /su-kien (tất cả sự kiện). Có danh mục thì bỏ từ khoá; ngày từ–đến chỉ đi với "Tự chọn ngày" */
export function eventListPath(filter = {}) {
  const f = { ...filter }
  if (f.category) f.query = ''
  if (f.day !== 'tu-chon') f.from = f.to = ''
  if (!(f.page > 1)) f.page = ''
  const params = new URLSearchParams()
  for (const [key, name] of Object.entries(PARAM)) if (f[key]) params.set(name, f[key])
  return params.size ? `/su-kien?${params}` : '/su-kien'
}

const known = (list, id) => (list.some((x) => x.id === id) ? id : '')
const date = (s) => (/^(19|[2-9]\d)\d{2}-\d{2}-\d{2}$/.test(s || '') ? s : '') // năm 0002 là link lưu lúc gõ dở

/** Địa chỉ → bộ lọc. Giá trị lạ (gõ tay, link hỏng) coi như không chọn */
export function readEventFilter(params) {
  const get = (key) => params.get(PARAM[key])
  const category = known(categories, get('category')) || null
  const day = known(DAYS, get('day'))
  const custom = day === 'tu-chon'
  return {
    category,
    query: category ? '' : (get('query') || '').trim(),
    day,
    from: custom ? date(get('from')) : '',
    to: custom ? date(get('to')) : '',
    price: known(PRICES, get('price')),
    city: (get('city') || '').trim(),
    status: known(STATUSES, get('status')),
    sort: known(SORTS, get('sort')),
    page: /^[1-9]\d{0,2}$/.test(get('page') || '') ? Number(get('page')) : 1,
  }
}

/** Số ô lọc đang bật (không tính danh mục, từ khoá) */
export const countFilters = (f = {}) => [f.day, f.price, f.city, f.status].filter(Boolean).length

const DAY_MS = 86_400_000
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10)

/** [từ, đến] dạng yyyy-mm-dd theo giờ Việt Nam; '' = không giới hạn */
function dayRange({ day, from, to }, now) {
  const vn = now.getTime() + 7 * 3_600_000
  const today = isoDay(vn)
  if (day === 'hom-nay') return [today, today]
  if (day === 'cuoi-tuan') {
    const dow = new Date(vn).getUTCDay()
    const sat = vn + (dow === 0 ? -1 : 6 - dow) * DAY_MS // Chủ nhật vẫn thuộc cuối tuần này
    return [isoDay(sat), isoDay(sat + DAY_MS)]
  }
  if (day === 'thang-nay') return [`${today.slice(0, 7)}-01`, `${today.slice(0, 7)}-31`]
  if (day === 'tu-chon') return from && to && from > to ? [to, from] : [from, to]
  return ['', '']
}

/** Lọc các thẻ của GET /api/events (start là suất đầu, dạng ISO giờ Việt Nam) */
export function filterEvents(events, filter = {}, now = new Date()) {
  const [from, to] = dayRange(filter, now)
  const price = PRICES.find((p) => p.id === filter.price)
  const status = STATUSES.find((s) => s.id === filter.status)
  return events.filter((e) => {
    const on = e.start.slice(0, 10)
    return (
      (!from || on >= from) &&
      (!to || on <= to) &&
      (!price || (e.minPrice >= price.min && e.minPrice < price.max)) &&
      (!filter.city || e.city === filter.city) &&
      (!status || status.states.includes(e.saleState))
    )
  })
}

/** Sắp xếp các thẻ; sự kiện đã diễn ra luôn nằm cuối, xếp theo ngày thì cái vừa diễn đứng trước */
export function sortEvents(events, sort = '') {
  const ended = (e) => e.saleState === 'ended'
  const byDate = (a, b) => new Date(a.start) - new Date(b.start)
  return [...events].sort((a, b) => {
    if (ended(a) !== ended(b)) return ended(a) ? 1 : -1
    const date = ended(a) ? byDate(b, a) : byDate(a, b)
    if (sort === 'gia-tang') return a.minPrice - b.minPrice || date
    if (sort === 'gia-giam') return b.minPrice - a.minPrice || date
    return sort === 'muon-nhat' ? byDate(b, a) : date
  })
}
