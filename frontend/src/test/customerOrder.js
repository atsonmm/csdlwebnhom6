/* Đơn của khách đúng dạng GET /api/orders (booking.orders_json) — dùng cho test "Vé của tôi" */
export function customerOrder(over = {}) {
  const start = new Date(Date.now() + 20 * 86400000)
  start.setHours(19, 30, 0, 0)
  return {
    id: 'TNP9A4A8DA', slug: 'dem-nhac-dang-ban', title: 'Đêm Nhạc Đang Bán', showId: '20261230-1930',
    start: start.toISOString(), startTime: '19:30', endTime: '22:00', venue: 'Nhà hát Lớn', address: '1 Tràng Tiền',
    items: [{ tierId: 've-2', name: 'VIP', price: 900000, qty: 1 }],
    tickets: [{ code: 'K7QF-29XM', tierId: 've-2', name: 'VIP', price: 900000, seat: null, checkedInAt: null }],
    subtotal: 900000, discount: 0, coupon: null, total: 900000, method: 'qr', status: 'paid',
    buyer: { name: 'Lê Thu Hà', email: 'ha@x.vn', phone: '0900000003' }, createdAt: '2026-11-07T05:12:18+07:00',
    ...over,
  }
}
