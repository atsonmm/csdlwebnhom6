/** 334800 -> "334.800 ₫" */
export const formatVND = (n) => `${n.toLocaleString('vi-VN')} ₫`

/** 1299 (nghìn đồng) -> "1.299K" */
/** Số ghế ngắn gọn khi chọn: A-1, B-12 */
export const seatCode = (s) => `${s.row}-${s.num}`

export const formatK = (n) => `${n.toLocaleString('vi-VN')}K`
