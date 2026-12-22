/* Dữ liệu giả dùng chung cho test trang Bảng câu hỏi / Thanh toán */
export const USER = { id: 1, name: 'Khách A', email: 'a@x.vn', phone: '0912345678', role: 'customer' }

export const QUESTIONS = [
  { id: 'terms', kind: 'consent', label: 'Đồng ý điều khoản?', help: 'Đọc kỹ điều khoản của chương trình', required: true, options: null },
  { id: 'who', kind: 'choice', label: 'Bạn đi cùng ai?', help: null, required: true, options: ['Một mình', 'Bạn bè'] },
  { id: 'note', kind: 'text', label: 'Ghi chú cho ban tổ chức', help: null, required: false, options: null },
]

/** Đơn đang giữ chỗ còn `leftMs` mili giây theo đồng hồ máy chủ */
export function makeHold(over = {}, leftMs = 14.5 * 60_000) {
  const now = Date.now()
  return {
    id: 'TNHOLD0001', status: 'pending', slug: 'ev-1', title: 'Kịch: Hẹn Anh Ở Bến Sông', showId: 's1',
    start: '2026-11-22T16:00:00+07:00', startTime: '16:00', endTime: '18:00', venue: 'Nhà hát Hoà Bình', address: '',
    items: [{ tierId: 'thuong', name: 'Vé thường', price: 360000, qty: 2 }], seats: [],
    subtotal: 720000, discount: 0, coupon: null, total: 720000, buyer: null, answers: {},
    serverNow: new Date(now).toISOString(), expiresAt: new Date(now + leftMs).toISOString(), ...over,
  }
}
