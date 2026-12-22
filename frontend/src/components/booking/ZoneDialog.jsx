import { useEffect, useRef } from 'react'
import { ChevronsRight, Gift, ScrollText, UserCheck, X } from 'lucide-react'
import { formatVND } from '@/utils/format'
import { cn } from '@/utils/utils'
import { Stepper } from './BookingParts'
import { useTranslation } from 'react-i18next'

/**
 * Hộp thoại chọn số lượng vé khi bấm một KHU ĐỨNG trên sơ đồ (kiểu Ticketbox, có cải tiến):
 * giá / còn lại / tối đa mỗi đơn, quyền lợi của hạng, tổng tiền cả đơn; nút cuối đổi từ "Vui lòng chọn vé"
 * thành "Tiếp tục · <tổng tiền> »" ngay khi đơn có vé. Đóng: ✕, Esc, bấm ra ngoài, "Chọn khu vực khác".
 * Như Ticketbox: một đơn chỉ một khu — tăng vé ở khu này thì vé đã chọn ở khu khác bị thay (BookingPage báo).
 * tier.max đã trừ số vé tài khoản đang giữ (hạn mức theo tài khoản).
 */
export default function ZoneDialog({ tier, qty, onQty, count, subtotal, onContinue, onClose }) {
  const { t } = useTranslation()
  const box = useRef(null)
  const n = qty[tier.id] || 0
  const others = count - n
  const soldOut = tier.remaining === 0
  const max = Math.max(0, Math.min(tier.max, tier.remaining))

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    box.current?.querySelector('button[aria-label^="Thêm 1 vé"]')?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[65] grid place-items-center bg-ink/60 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={`Khu ${tier.name}`} className="w-full max-w-md animate-pop overflow-hidden rounded-sm border border-line bg-surface text-ink">
        <div className="relative border-b-2 border-line px-5 pb-3 pt-4 text-center">
          <h2 className="font-display text-xl font-medium">Khu {tier.name}</h2>
          <p className="mt-0.5 text-xs text-muted">{t('Lưu ý: Bạn chỉ có thể chọn vé trong 1 khu vực')}</p>
          <button type="button" aria-label={t('Đóng')} onClick={onClose} className="absolute right-3 top-3 grid size-8 place-items-center rounded-full hover:bg-ink/10">
            <X className="size-5" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="h-10 w-2.5 shrink-0 rounded-full border border-line" style={{ background: tier.color }} />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-ok">{tier.name}</p>
              <p className="text-lg font-semibold">{formatVND(tier.price)}</p>
              <p className="tabular-nums text-[11px] font-semibold text-muted">
                {soldOut ? t('HẾT VÉ') : tier.remaining < 20 ? <span className="text-accent">{t('CHỈ CÒN')} {tier.remaining} {t('VÉ')}</span> : t('CÒN VÉ · TỐI ĐA {{max}} VÉ/ĐƠN', { max: tier.max })}
              </p>
            </div>
            <Stepper label={tier.name} value={n} max={max} disabled={soldOut} onChange={(v) => onQty(tier, v)} />
          </div>
          {tier.quotaFull && !soldOut && <p className="text-xs font-semibold text-accent">{t('Bạn đã mua đủ vé hạng này')}</p>}
          {tier.held > 0 && !tier.quotaFull && <p className="text-xs text-muted">{t('Bạn đã có')} {tier.held} {t('vé hạng này cho suất này — chọn thêm tối đa')} {tier.max} {t('vé.')}</p>}

          {(tier.minAge || tier.perks || tier.policy) && (
            <div className="max-h-[38vh] space-y-3 overflow-y-auto rounded-sm border border-line bg-bg px-3.5 py-3 text-sm">
              {tier.minAge > 0 && (
                <p className="flex items-center gap-2 font-bold uppercase tracking-wide text-accent">
                  <UserCheck className="size-4 shrink-0" /> {t('Khu vực dành cho người tham dự từ')} {tier.minAge} {t('tuổi')}
                </p>
              )}
              {tier.perks && (
                <div className="flex gap-2.5">
                  <Gift className="mt-0.5 size-4 shrink-0 text-ok" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-muted">{t('Quyền lợi')}</p>
                    <p className="whitespace-pre-line">{tier.perks}</p>
                  </div>
                </div>
              )}
              {tier.policy && (
                <div className="flex gap-2.5">
                  <ScrollText className="mt-0.5 size-4 shrink-0 text-muted" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-muted">{t('Chính sách')}</p>
                    <p className="whitespace-pre-line">{tier.policy}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {n > 0 && (
            <p className="flex items-baseline justify-between border-t-2 border-dashed border-line pt-3 text-sm">
              <span>
                {n} × {formatVND(tier.price)}
              </span>
              <b className="tabular-nums">{formatVND(n * tier.price)}</b>
            </p>
          )}
          {others > 0 && n === 0 && <p className="-mt-2 text-xs text-muted">{t('Chọn vé ở khu này sẽ thay')} {others} {t('vé đang chọn ở khu khác.')}</p>}
        </div>

        <div className="space-y-2 px-5 pb-5">
          <button type="button" onClick={onClose} className="w-full text-sm font-bold text-ok hover:underline">
            {t('Chọn khu vực khác')}
          </button>
          <button
            type="button"
            disabled={count === 0}
            onClick={onContinue}
            className={cn(
              'flex w-full items-center justify-center gap-2 rounded-sm border px-4 py-3 text-base transition font-semibold',
              count === 0 ? 'cursor-not-allowed border-line bg-ink/10 text-ink/40' : 'border-ok bg-ok text-bg hover:brightness-110',
            )}
          >
            {count === 0 ? t('Vui lòng chọn vé') : t('Tiếp tục · {{v0}}', { v0: formatVND(subtotal) })}
            <ChevronsRight className="size-5" />
          </button>
        </div>
      </div>
    </div>
  )
}
