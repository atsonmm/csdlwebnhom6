import { cities } from '@/constants/discover'

/* Bản đồ của sự kiện: máy chủ chỉ có địa chỉ dạng chữ (không có toạ độ) nên tìm theo địa chỉ */

// "240 Ba Tháng Hai", "Số 12A/3 Nguyễn Huệ": có số nhà và tên đường
const STREET = /^(số\s+)?\d[\d\p{L}/-]*\s+\p{L}/iu
const names = (text, part) => text.toLowerCase().includes(part.toLowerCase())

/**
 * Điểm cần tìm: địa chỉ, thêm thành phố nếu địa chỉ chưa ghi (thiếu là Google dễ tìm sang tỉnh khác).
 * Địa chỉ chung chung (chỉ có phường) thì thêm tên địa điểm; riêng sự kiện mẫu (không có organizer.id)
 * dùng địa điểm bịa nên không thêm. Không có địa chỉ thì tên địa điểm + thành phố. Online → null
 */
export function mapQuery(event) {
  if (event.isOnline) return null
  const venue = event.venue?.trim()
  const address = event.address?.trim()
  const city = event.city?.trim()
  const known = cities.find((c) => c.match?.includes(city)) // "Hồ Chí Minh" trống không Google hay tìm lệch → "TP. Hồ Chí Minh"
  const hasCity = !city || (known?.match || [city]).some((name) => names(address || '', name))
  if (!address) return [venue, city].filter(Boolean).join(', ') || null
  const addVenue = venue && event.organizer?.id && !STREET.test(address) && !names(address, venue)
  return [addVenue && venue, address, !hasCity && (known?.name || city)].filter(Boolean).join(', ')
}

/** Mở Google Maps (điện thoại: mở ứng dụng nếu có) với điểm đến điền sẵn, đi từ vị trí của người xem */
export const directionsUrl = (query) => `https://www.google.com/maps/dir/?${new URLSearchParams({ api: 1, destination: query })}`

/** Bản đồ nhúng trong trang, không cần khoá API */
export const mapEmbedUrl = (query, lang = 'vi') => `https://maps.google.com/maps?${new URLSearchParams({ q: query, hl: lang, z: 15, output: 'embed' })}`
