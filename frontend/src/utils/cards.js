import { tx } from '@/i18n'
/* ==========================================================================
   THẺ SỰ KIỆN: JSON của API → đúng props mà các card hiện có đang đọc
   (giữ nguyên giao diện; chỉ đổi nguồn dữ liệu). Mọi thẻ đều kèm slug để dựng link.
   Đầu vào: EventCard / HomeCard của API (start là ISO +07:00, minPrice tính bằng đồng,
   HomeCard có thêm meta = phần trang trí của thẻ).
   ========================================================================== */
const pad = (n) => String(n).padStart(2, '0')
const date = (iso) => new Date(iso)

const WEEKDAY_UPPER = ['CHỦ NHẬT', 'THỨ HAI', 'THỨ BA', 'THỨ TƯ', 'THỨ NĂM', 'THỨ SÁU', 'THỨ BẢY']
const WEEKDAY_CODE = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

/** "15 Th 11" */
const dayTh = (d) => `${pad(d.getDate())} Th ${d.getMonth() + 1}`
/** "05.12" */
const ddmm = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`
/** "02.01.2027" */
const ddmmyyyy = (d) => `${ddmm(d)}.${d.getFullYear()}`
/** Giá theo nghìn đồng như các thẻ đang hiển thị */
const priceK = (c) => c.minPrice / 1000
/** Poster BTC upload (wizard, migration 0009); null → thẻ giữ ảnh giữ chỗ cũ */
const poster = (c) => c.posterUrl || null
/** Thẻ ngang (16:9, 16:10) và banner: ảnh ngang trước; dùng ảnh dọc ở đây sẽ bị cắt mất đầu người */
const wide = (c) => c.bannerUrl || c.posterUrl || null

/** Chữ trên nhãn tình trạng bán (EventBadge) */
const SALE_LABEL = {
  new: 'MỚI MỞ BÁN',
  'on-sale': 'ĐANG MỞ BÁN',
  coming: 'SẮP MỞ BÁN',
  low: 'SẮP HẾT VÉ',
  'sold-out': 'HẾT VÉ',
  closed: 'ĐÃ ĐÓNG BÁN',
  ended: 'ĐÃ DIỄN RA',
}
export const saleLabel = (state) => tx(SALE_LABEL[state] ?? SALE_LABEL['on-sale'])
/** Không còn mua được từ sàn */
export const isUnavailable = (state) => ['sold-out', 'closed', 'ended'].includes(state)
/** Tình trạng bán do máy chủ tính; phản hồi cũ chưa có saleState thì suy từ status */
const saleState = (c) => c.saleState ?? (c.status === 'coming' ? 'coming' : 'on-sale')

/** TicketCard / SquareEventCard: { id, slug, title, city, date: "dd Th m", price, category } */
export function toTicketCard(c) {
  return { id: c.slug, slug: c.slug, title: c.title, city: c.city, date: dayTh(date(c.start)), price: priceK(c), category: c.category, poster: poster(c), wide: wide(c), state: saleState(c) }
}

/** CityExplorer / CategoryRow (khu "catalog" của trang chủ): như TicketCard + cityId từ meta */
export function toCatalogCard(c) {
  return { ...toTicketCard(c), cityId: c.meta?.cityId }
}

/** HeroBanner */
export function toHeroBanner(c) {
  const d = date(c.start)
  return {
    id: c.slug,
    slug: c.slug,
    no: c.meta?.no,
    state: saleState(c),
    status: saleLabel(saleState(c)),
    title: c.title,
    venue: `${c.venue} · ${c.city}`,
    weekday: tx(WEEKDAY_UPPER[d.getDay()]),
    day: pad(d.getDate()),
    month: `TH ${pad(d.getMonth() + 1)}`,
    time: c.startTime,
    wide: wide(c),
  }
}

/** EventCard (khu "Sắp mở bán" / "Mới mở bán") */
export function toEventCard(c, section) {
  // Tab "Mới mở bán": vé đang bán bình thường vẫn ghi MỚI MỞ BÁN; hết vé, sắp hết… thì ghi đúng tình trạng
  const state = section === 'featured-new' && saleState(c) === 'on-sale' ? 'new' : saleState(c)
  return {
    id: c.slug,
    slug: c.slug,
    state,
    status: saleLabel(state),
    date: ddmmyyyy(date(c.start)),
    time: c.startTime,
    title: c.title,
    venue: `${c.venue}, ${c.city}`,
    poster: poster(c),
  }
}

/** TrendingCard: rank + màu số từ meta */
export function toTrendingCard(c) {
  return { id: c.slug, slug: c.slug, rank: c.meta?.rank, num: c.meta?.num, date: ddmm(date(c.start)), title: c.title, wide: wide(c), state: saleState(c) }
}

/** Dòng lịch diễn: cuối tuần dùng "T7"/"CN", lịch tháng dùng "dd.mm" */
export function toScheduleItem(c, kind) {
  const d = date(c.start)
  return {
    id: c.slug,
    slug: c.slug,
    day: kind === 'weekend' ? tx(WEEKDAY_CODE[d.getDay()]) : ddmm(d),
    time: c.startTime,
    title: c.title,
    venue: c.venue,
    price: priceK(c),
  }
}

/** Cắt danh sách cho vừa các hàng đủ `cols` thẻ (tối đa `max`), để lưới không hở ô ở hàng cuối; chưa đủ một hàng thì giữ nguyên */
export const fullRows = (list, cols, max = Infinity) => {
  const n = Math.min(list.length, max)
  return list.slice(0, n < cols ? n : n - (n % cols))
}
