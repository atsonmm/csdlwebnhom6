/* ==========================================================================
   NHÃN TRẠNG THÁI DÙNG CHUNG cho Khán giả, Ban tổ chức và Admin
   - ORDER_STATUS: đúng các giá trị orders.status trong CSDL
   - STATUS: phase sự kiện do máy chủ tính (manage.phase_of)
   ========================================================================== */

export const ORDER_STATUS = {
  pending: { label: 'Đang giữ chỗ', tone: 'amber' }, // giữ vé 15 phút, chưa thanh toán (migration 0018)
  paid: { label: 'Đã trả', tone: 'forest' },
  refunded: { label: 'Đã hoàn', tone: 'tomato' },
  cancelled: { label: 'Đã huỷ', tone: 'muted' },
  expired: { label: 'Hết hạn', tone: 'muted' }, // hết 15 phút giữ chỗ hoặc người mua chọn lại vé
}

/** Nhãn đơn; khoá lạ hiện nguyên chữ (không bao giờ rơi về "Đã trả") */
export const orderStatus = (s) => ORDER_STATUS[s] || { label: String(s ?? '—'), tone: 'muted' }

/** Con dấu + màu ô ngày theo phase sự kiện */
export const STATUS = {
  'on-sale': { label: 'Đang bán', tone: 'forest', date: 'bg-accent text-bg' },
  'upcoming-sale': { label: 'Sắp mở bán', tone: 'amber', date: 'bg-surface text-ink' },
  pending: { label: 'Chờ duyệt', tone: 'tomato', date: 'bg-[#a87400]/15 text-ink' },
  rejected: { label: 'Bị trả lại', tone: 'muted', date: 'bg-line text-ink' },
  closed: { label: 'Đang diễn', tone: 'ink', date: 'bg-ink text-bg' },
  ended: { label: 'Đã diễn', tone: 'cobalt', date: 'bg-line text-ink' },
  cancelled: { label: 'Đã huỷ', tone: 'muted', date: 'bg-line text-ink/50 line-through' },
}
