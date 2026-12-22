/* Dữ liệu mẫu cho các trang xem thử (/__dev/*) — chỉ dùng khi phát triển, không gọi mạng */
const start = (days) => new Date(Date.now() + days * 86400000).toISOString()

const ticket = (over = {}) => ({ code: 'K7QF-29XM', tierId: 'a', name: 'Khu A', price: 1200000, seat: 'A5-12', checkedInAt: null, ...over })

export const order = (over = {}) => ({
  id: 'TNP9A4A8DA', slug: 'lumina-wave-2026-song-am-tuong-lai', title: 'Lumina Wave 2026: Sóng Âm Tương Lai', showId: '20261130-1930',
  start: start(9), startTime: '19:30', endTime: '22:00', venue: 'Nhà hát lớn Hà Nội', address: '1 Tràng Tiền, Hoàn Kiếm',
  items: [{ tierId: 'a', name: 'Khu A', price: 1200000, qty: 1 }], tickets: [ticket()],
  subtotal: 1200000, discount: 0, coupon: null, total: 1200000, method: 'qr', status: 'paid',
  buyer: { name: 'Nguyễn Minh Anh', email: 'minhanh@example.com', phone: '0900000003' }, createdAt: start(-1),
  ...over,
})

export const ORDERS = [
  order(),
  order({
    id: 'TNMULTI001', total: 3600000, items: [{ tierId: 'a', name: 'Khu A', price: 1200000, qty: 3 }],
    tickets: [ticket({ code: 'AAAA-1111', seat: 'A5-12' }), ticket({ code: 'BBBB-2222', seat: 'A5-13', checkedInAt: start(0) }), ticket({ code: 'CCCC-3333', seat: 'A5-14', resale: { status: 'listed', listingId: 'RSL123456789', price: 1200000 } })],
  }),
  order({ id: 'TNREF00001', status: 'refunded', eventStatus: 'cancelled', refundAmount: 1200000, cancelReason: 'Ca sĩ ốm nặng', title: 'Đêm Nhạc Bị Huỷ' }),
  order({ id: 'TNPAST0001', title: 'Trạm Âm Thanh 2025', start: start(-40), tickets: [ticket({ code: 'PAST-9999', checkedInAt: start(-40) })] }),
]

export const HOLD = {
  title: 'Lumina Wave 2026: Sóng Âm Tương Lai', start: start(9), startTime: '19:30', endTime: '22:00', venue: 'Nhà hát lớn Hà Nội',
  items: [{ tierId: 'a', name: 'Khu A', price: 1200000, qty: 2 }], seats: [{ label: 'A5-12' }, { label: 'A5-13' }], subtotal: 2400000, discount: 0, total: 2400000,
}

const TICKET_INFO = { code: 'K7QF-29XM', orderId: 'TNP9A4A8DA', eventTitle: 'Lumina Wave 2026: Sóng Âm Tương Lai', tierName: 'VIP', seat: 'Hàng B · Ghế 12', buyerName: 'Lê Thu Hà', checkedInAt: start(0) }

export const SCANS = {
  green: { id: 'g', kind: 'checked-in', ticket: TICKET_INFO, showToday: true },
  amber: { id: 'a', kind: 'already', ticket: TICKET_INFO, showToday: false },
  red: { id: 'r', kind: 'error', message: 'Không tìm thấy vé với mã này', ticket: { code: 'XXXX-0000' } },
}