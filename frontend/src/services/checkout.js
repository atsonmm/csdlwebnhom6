import { api } from './api'

/*
 * Đặt vé có giữ chỗ 15 phút (spec 2026-11-11-checkout-hold-questions) — toàn bộ gọi API của luồng này nằm ở đây.
 * Tài liệu API: docs/FRONTEND_FEATURES_GUIDE.md. Lỗi: 409 hết hạn / hết vé · 410 đơn không còn giữ · 400 sai dữ liệu.
 */

/** Giữ chỗ: payload như POST /orders nhưng chưa cần buyer / method → hold (có expiresAt, serverNow) */
export const holdOrder = (payload) => api('/orders/hold', { method: 'POST', body: payload }).then((d) => d.hold)

/** Giữ chỗ mua lại vé của một tin bán lại: choice = { qty } | { seatIds } | {}, kèm price đang thấy → hold (kind 'resale', có expiresAt, serverNow) */
export const holdResale = (listingId, choice = {}) =>
  api(`/resale/listings/${encodeURIComponent(listingId)}/hold`, { method: 'POST', body: choice }).then((d) => d.hold)

/** Đọc lại đơn đang giữ (tải lại trang vẫn tiếp tục được); 410 nếu hết hạn */
export const getHold = (id) => api(`/orders/${id}/hold`).then((d) => d.hold)

/** Đơn đang giữ (còn hạn) mới nhất của tôi ở sự kiện này → hold hoặc null */
export const getActiveHold = (slug) => api(`/orders/hold/active?slug=${encodeURIComponent(slug)}`).then((d) => d.hold)

/** Mọi đơn đang giữ (còn hạn) của tôi, đơn sắp hết giờ trước → [hold] */
export const getActiveHolds = () => api('/orders/holds').then((d) => d.holds)

/** Lưu người nhận vé + câu trả lời bảng câu hỏi (thay lần lưu trước) → hold mới */
export const saveAnswers = (id, { buyer, answers }) =>
  api(`/orders/${id}/answers`, { method: 'POST', body: { buyer, answers } }).then((d) => d.hold)

/** Thanh toán: chỉ gửi phương thức + mã giảm giá (người mua đã lưu ở bước câu hỏi) → order đã trả, có vé */
export const confirmOrder = (id, { method, coupon }) =>
  api(`/orders/${id}/confirm`, { method: 'POST', body: { method, coupon: coupon || '' } }).then((d) => d.order)

/** Lấy mã VietQR cho đơn đang giữ (chốt luôn mã giảm giá) → { bank, account, holder, amount, total, memo, qr, auto } */
export const startPayment = (id, coupon) =>
  api(`/orders/${id}/payment`, { method: 'POST', body: { coupon: coupon || '' } }).then((d) => d.payment)

/** Tiền đã về chưa → { status, order } (order có vé khi status = 'paid') */
export const getPaymentStatus = (id) => api(`/orders/${id}/payment`)

/** "Chọn lại vé" / "Hủy đơn": nhả kho và ghế ngay */
export const cancelHold = (id) => api(`/orders/${id}/hold`, { method: 'DELETE' })

/** Câu hỏi của sự kiện (công khai) → [{ id, kind, label, help, required, options }] */
export const getQuestions = (slug) => api(`/events/${encodeURIComponent(slug)}/questions`).then((d) => d.questions)

/*
 * Nhớ trang chọn vé của một đơn (sessionStorage) để hết giờ / "Chọn lại vé" quay về đúng sự kiện + suất —
 * lỗi 410 của GET /orders/{id}/hold không kèm slug. Lỗi lưu trữ (chế độ riêng tư…) bị bỏ qua.
 */
export const rememberPick = (orderId, path) => {
  try {
    window.sessionStorage.setItem(`tn:pick:${orderId}`, path)
  } catch {
    /* không có sessionStorage: về trang chủ */
  }
}
export const recallPick = (orderId) => {
  try {
    return window.sessionStorage.getItem(`tn:pick:${orderId}`)
  } catch {
    return null
  }
}
