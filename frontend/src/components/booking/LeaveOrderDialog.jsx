import { useEscapeKey } from '@/hooks'
import { useTranslation } from 'react-i18next'

/**
 * Hộp thoại "Hủy đơn hàng?" khi rời trang đếm giờ (giống Ticketbox). Component mỏng: chỉ hiển thị, logic ở useLeaveGuard.
 * onStay = "Ở lại" (cũng là Esc), onLeave = "Hủy đơn" (nhả giữ chỗ rồi đi tiếp). stayLabel: chữ khác cho nút "Ở lại". busy = đang nhả giữ chỗ.
 */
export default function LeaveOrderDialog({ open, busy = false, onStay, onLeave, stayLabel }) {
  const { t } = useTranslation()
  useEscapeKey(onStay, open && !busy)
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="leave-order-title" className="w-full max-w-sm rounded-sm border border-line bg-surface p-6">
        <h2 id="leave-order-title" className="text-center font-display text-xl font-medium">{t('Hủy đơn hàng?')}</h2>
        <p className="mt-4 text-sm">{t('Bạn có chắc chắn muốn tiếp tục?')}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          <li>{t('Bạn sẽ mất vị trí mình đã lựa chọn.')}</li>
          <li>{t('Đơn hàng đang trong quá trình thanh toán hoặc đã thanh toán thành công cũng có thể bị huỷ.')}</li>
        </ul>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={onLeave} disabled={busy} className="min-h-11 rounded-sm border border-danger px-4 py-2 font-bold text-danger disabled:opacity-50">
            {t('Hủy đơn')}
          </button>
          <button type="button" onClick={onStay} disabled={busy} className="min-h-11 rounded-sm border border-ok bg-ok px-4 py-2 font-bold text-bg disabled:opacity-50">
            {stayLabel || t('Ở lại')}
          </button>
        </div>
      </div>
    </div>
  )
}
