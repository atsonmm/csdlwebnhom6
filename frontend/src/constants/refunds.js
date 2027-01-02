/** Lý do xin hoàn tiền một đơn: id khớp backend/app/models/refunds.py */
export const REFUND_REASONS = [
  { id: 'date_changed', label: 'Sự kiện đổi ngày, tôi không dự được' },
  { id: 'event_changed', label: 'Đổi địa điểm hoặc nghệ sĩ chính' },
  { id: 'payment_error', label: 'Lỗi thanh toán, bị trừ tiền nhiều lần' },
  { id: 'other', label: 'Lý do khác' },
]
