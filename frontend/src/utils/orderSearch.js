import { normalizeVi } from './utils.js'

/** Chữ tìm được của một đơn: sự kiện, địa điểm, mã đơn, hạng vé, mã vé (có và không có gạch nối), ghế */
const textOf = (o) => normalizeVi([
  o.title, o.venue, o.address, o.id,
  ...(o.items || []).map((i) => i.name),
  ...(o.tickets || []).flatMap((k) => [k.code, k.code?.replaceAll('-', ''), k.seat]),
].filter(Boolean).join(' | '))

/** Đơn khớp MỌI từ trong ô tìm (không phân biệt dấu, hoa thường, thứ tự từ); ô trống → giữ nguyên danh sách */
export function searchOrders(orders, query) {
  const words = normalizeVi(query).split(/\s+/).filter(Boolean)
  if (!words.length) return orders
  return orders.filter((o) => {
    const text = textOf(o)
    return words.every((x) => text.includes(x))
  })
}
