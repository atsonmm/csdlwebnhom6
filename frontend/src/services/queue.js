import { api } from './api'

/*
 * Phòng chờ theo từng sự kiện. Mọi hàm trả { state: 'waiting' | 'active' | 'none', code, ahead, aheadAtJoin, pickUntil,
 * serverNow, soldOut, pollAfter }. Lỗi: 400 chưa mở bán · 401 chưa đăng nhập · 404 không có sự kiện · 409 đã đóng bán.
 */
const path = (slug) => `/events/${encodeURIComponent(slug)}/queue`

/** Vào hàng, hoặc lấy lại chỗ đang có (tải lại trang không mất chỗ) */
export const joinQueue = (slug) => api(path(slug), { method: 'POST' })

/** Hỏi định kỳ khi đang chờ; cũng là tín hiệu "tôi còn ở đây" */
export const pollQueue = (slug) => api(path(slug))

/** Rời hàng / thôi chọn vé: trả chỗ ngay */
export const leaveQueue = (slug) => api(path(slug), { method: 'DELETE' })

/** Ban tổ chức: { limit, active, waiting } */
export const getQueueStats = (eventId) => api(`/organizer/events/${eventId}/queue`)
export const setQueueLimit = (eventId, limit) => api(`/organizer/events/${eventId}/queue`, { method: 'PUT', body: { limit } })
