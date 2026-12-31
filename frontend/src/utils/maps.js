/* Bản đồ của sự kiện: máy chủ chỉ có địa chỉ dạng chữ (không có toạ độ) nên tìm theo địa chỉ */

/** Điểm cần tìm: địa chỉ (số nhà, phường, tỉnh); sự kiện cũ không có địa chỉ thì tên địa điểm + thành phố. Online → null */
export function mapQuery(event) {
  if (event.isOnline) return null
  return event.address?.trim() || [event.venue, event.city].filter(Boolean).join(', ') || null
}

/** Mở Google Maps (điện thoại: mở ứng dụng nếu có) với điểm đến điền sẵn, đi từ vị trí của người xem */
export const directionsUrl = (query) => `https://www.google.com/maps/dir/?${new URLSearchParams({ api: 1, destination: query })}`

/** Bản đồ nhúng trong trang, không cần khoá API */
export const mapEmbedUrl = (query, lang = 'vi') => `https://maps.google.com/maps?${new URLSearchParams({ q: query, hl: lang, z: 15, output: 'embed' })}`
