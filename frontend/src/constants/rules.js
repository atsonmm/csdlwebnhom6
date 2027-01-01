/* Quy tắc hiển thị khi đặt vé — máy chủ FastAPI tự kiểm tra lại; mã giảm giá nằm trong CSDL */

/** Số vé tối đa mỗi đơn hàng — chỉ là giá trị dự phòng; giá trị thật là event.maxPerOrder từ API (backend/app/rules.py) */
export const MAX_PER_ORDER = 10
/** Mặc định "tối đa mỗi đơn" của một loại vé khi BTC không nhập (TIER_MAX_PER_ORDER ở backend/app/config/rules.py) */
export const TIER_MAX_PER_ORDER = 10

/** Chỉ đăng bán lại được khi còn ít nhất chừng này giờ nữa mới diễn (RESALE_CUTOFF_HOURS ở backend/app/config/rules.py) */
export const RESALE_CUTOFF_HOURS = 2

/** Thời gian giữ vé ở bước thanh toán (phút) */
export const HOLD_MINUTES = 15

export const PAYMENT_METHODS = ['qr', 'wallet', 'card']
export const PAYMENT_METHOD_LABEL = { qr: 'QR ngân hàng', wallet: 'Ví điện tử', card: 'Thẻ ATM / Visa' }
