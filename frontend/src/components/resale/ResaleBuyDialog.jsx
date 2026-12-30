import { useEffect, useState } from 'react'
import { ChevronsRight, X } from 'lucide-react'
import { Stepper } from '@/components/booking/BookingParts'
import { showLabel } from '@/components/resale/ResaleListingCard'
import { tierColor } from '@/hooks/useResale'
import { formatVND, seatCode } from '@/utils/format'
import { cn } from '@/utils/utils'
import { useTranslation } from 'react-i18next'

/**
 * Hộp thoại chọn vé của MỘT tin bán lại.
 * - Tin "Mua cả tin": không chọn gì, tổng = giá × số vé còn lại.
 * - Mua lẻ, vé theo khu / loại vé: bộ tăng giảm số lượng (mặc định mua hết).
 * - Mua lẻ, vé ghế: tick từng ghế (gửi mã GHẾ, không bao giờ là mã vé).
 * onContinue({ qty } | { seatIds } | {}) → bước thanh toán.
 */
export default function ResaleBuyDialog({ listing: l, onClose, onContinue }) {
  const { t } = useTranslation()
  const seated = l.seats?.length > 0
  const limit = l.maxBuy == null ? l.qty : Math.min(l.qty, l.maxBuy) // hạn mức tài khoản: còn mua thêm được bao nhiêu vé
  const [qty, setQty] = useState(limit)
  const [busy, setBusy] = useState(false)
  const [seatIds, setSeatIds] = useState(() => new Set())

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const wholeBlocked = !l.allowPartial && limit < l.qty // phải mua cả tin nhưng vượt hạn mức
  const n = !l.allowPartial ? l.qty : seated ? seatIds.size : qty
  const toggle = (id) =>
    setSeatIds((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else if (next.size < limit) next.add(id)
      return next
    })
  const choice = !l.allowPartial ? {} : seated ? { seatIds: l.seats.filter((s) => seatIds.has(s.id)).map((s) => s.id) } : { qty }

  return (
    <div className="fixed inset-0 z-[65] grid place-items-center bg-ink/60 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={t('Mua tin {{id}}', { id: l.id })} className="max-h-[92vh] w-full max-w-md animate-pop overflow-y-auto rounded-sm border border-line bg-surface text-ink">
        <div className="relative border-b border-line px-5 pb-3 pt-4">
          <button type="button" aria-label={t('Đóng')} onClick={onClose} className="absolute right-2 top-2 grid size-11 place-items-center rounded-full hover:bg-bg">
            <X className="size-4" />
          </button>
          <p className="text-[11px] font-semibold tracking-[0.1em] text-accent uppercase">{t('VÉ BÁN LẠI ·')} {l.id}</p>
          <h2 className="mt-1 flex items-center gap-2 pr-8 font-display text-xl font-medium leading-tight">
            <span aria-hidden className="size-3.5 shrink-0 rounded-full border border-line" style={{ background: tierColor(l.tier) }} />
            {l.tier.name}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {t('Suất')} {showLabel(l.start, l.startTime)} · {formatVND(l.price)} {t('/ vé')}
            {l.discountPct > 0 && (
              <>
                {' '}
                (<s>{formatVND(l.originalPrice)}</s> −{l.discountPct}%)
              </>
            )}
          </p>
        </div>

        <div className="space-y-3 px-5 py-4">
          {!l.allowPartial ? (
            <p className="rounded-sm bg-bg px-3 py-2 text-sm">
              {t('Người bán chỉ bán')} <b>{t('cả')} {l.qty} {t('vé')}</b> {t('trong tin này')}{seated ? t(' (ghế {{v0}})', { v0: l.seats.map(seatCode).join(', ') }) : ''}.
            </p>
          ) : seated ? (
            <div>
              <p className="mb-2 text-sm font-bold">{t('Chọn ghế')}</p>
              <ul className="flex flex-wrap gap-2">
                {l.seats.map((s) => (
                  <li key={s.id}>
                    <label className={cn('flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border px-3 py-1.5 text-sm font-semibold', seatIds.has(s.id) ? 'border-accent bg-accent/10' : 'border-line bg-white')}>
                      <input type="checkbox" className="size-4 accent-ink" checked={seatIds.has(s.id)} onChange={() => toggle(s.id)} aria-label={t('Ghế {{v0}}', { v0: seatCode(s) })} />
                      {seatCode(s)}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold">{t('Số lượng (còn')} {l.qty})</span>
              <Stepper value={qty} onChange={(v) => setQty(Math.max(0, Math.min(limit, v)))} max={limit} label={l.tier.name} />
            </div>
          )}
          {l.maxBuy != null && (
            <p className={cn('text-xs font-semibold', limit === 0 || wholeBlocked ? 'text-danger' : 'text-muted')}>
              {limit === 0 ? t('Bạn đã đạt hạn mức vé hạng này cho suất này.') : wholeBlocked ? t('Tin này bán cả {{n}} vé, vượt hạn mức của bạn (còn mua được {{m}} vé).', { n: l.qty, m: limit }) : t('Bạn còn mua được {{m}} vé hạng này.', { m: limit })}
            </p>
          )}
          <p className="text-xs text-muted">{t('Sau khi thanh toán bạn nhận vé điện tử với mã check-in mới; mã cũ của người bán bị huỷ.')}</p>
        </div>

        <div className="border-t border-line p-4">
          <p className="mb-2 flex items-baseline justify-between text-sm">
            <span className="text-muted">{t('Tổng cộng ·')} {n} {t('vé')}</span>
            <b className="font-display text-xl text-ok">{formatVND(n * l.price)}</b>
          </p>
          <button
            type="button"
            disabled={n === 0 || busy || wholeBlocked}
            onClick={async () => {
              setBusy(true)
              try {
                await onContinue(choice)
              } finally {
                setBusy(false)
              }
            }}
            className="flex h-12 w-full items-center justify-center gap-1.5 rounded-sm bg-ok font-bold text-white transition hover:brightness-110 disabled:bg-ink/15 disabled:text-ink/50"
          >
            {n === 0 ? (seated ? t('Vui lòng chọn ghế') : t('Vui lòng chọn vé')) : t('Tiếp tục · {{v0}}', { v0: formatVND(n * l.price) })}
            <ChevronsRight className="size-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
