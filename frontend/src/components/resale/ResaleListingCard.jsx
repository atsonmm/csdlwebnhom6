import { tierColor } from '@/hooks/useResale'
import { formatVND, seatCode } from '@/utils/format'
import { cn } from '@/utils/utils'
import { useTranslation } from 'react-i18next'
import { tx } from '@/i18n'

const pad = (n) => String(n).padStart(2, '0')
/** "19:30 · 30/12/2026" */
export const showLabel = (start, time) => {
  const d = new Date(start)
  return `${time ?? `${pad(d.getHours())}:${pad(d.getMinutes())}`} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}

const STATUS = { sold: 'Đã bán hết', cancelled: 'Đã gỡ', closed: 'Đã đóng (suất đã diễn)' }

/** Một dòng nhãn – giá trị của thẻ */
function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-muted">{label}</span>
      <span className="text-right font-semibold">{children}</span>
    </div>
  )
}

/**
 * Thẻ tin bán lại (nền sáng như các thẻ khác của web) — dùng cho người mua (nút "Mua") và người bán (nút "Gỡ tin" qua `action`).
 * Hiện giá gốc gạch ngang + % rẻ hơn, số ghế dạng A-1; tên khu xuống dòng (tối đa 2 dòng) thay vì cắt "…".
 */
export default function ResaleListingCard({ listing: l, onBuy, action, className }) {
  const { t } = useTranslation()
  const color = tierColor(l.tier)
  const closed = l.status !== 'listed'
  const cheaper = l.discountPct > 0
  return (
    <article
      aria-label={t('Tin {{id}}', { id: l.id })}
      className={cn('flex h-full flex-col overflow-hidden rounded-sm border border-line bg-surface text-ink', className)}
    >
      <header className="flex items-start gap-2.5 border-b border-line bg-bg px-4 py-3">
        <span aria-hidden className="mt-1 size-3.5 shrink-0 rounded-full" style={{ background: color }} />
        <h3 className="line-clamp-2 font-display text-base font-medium leading-snug">{l.tier.name}</h3>
      </header>
      <div className="flex flex-1 flex-col gap-2.5 px-4 pb-4 pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-bold', l.allowPartial ? 'bg-accent text-white' : 'bg-ok text-white')}>
            {l.allowPartial ? t('Mua lẻ') : t('Mua cả tin')}
          </span>
          <span className="tabular-nums text-xs text-muted">{l.id}</span>
        </div>
        <Row label={t('Số lượng')}>{closed ? t('{{soldQty}} đã bán', { soldQty: l.soldQty }) : l.qty}</Row>
        {l.seats?.length > 0 && <Row label={t('Ghế')}>{l.seats.map(seatCode).join(', ')}</Row>}
        <Row label={t('Suất diễn')}>{showLabel(l.start, l.startTime)}</Row>
        <div className="mt-auto border-t border-dashed border-line pt-2.5">
          <div className="flex items-end justify-between gap-2">
            <span className="text-sm text-muted">{t('Giá mỗi vé')}</span>
            <span className="font-display text-xl font-medium text-ok">{formatVND(l.price)}</span>
          </div>
          <p className="mt-0.5 text-right text-xs text-muted">
            {cheaper ? (
              <>
                <s>{formatVND(l.originalPrice)}</s> <b className="font-bold text-ink">−{l.discountPct}%</b>
              </>
            ) : (
              t('bằng giá gốc')
            )}
          </p>
        </div>
        {closed ? (
          <p className="text-center text-sm font-bold text-muted">
            {STATUS[l.status] ? tx(STATUS[l.status]) : l.status}
            {l.earned > 0 && t(' · nhận {{v0}}', { v0: formatVND(l.earned) })}
          </p>
        ) : action ? (
          action
        ) : l.mine ? (
          <p className="rounded-sm border border-line py-2.5 text-center text-sm font-bold text-muted">{t('Tin của bạn')}</p>
        ) : (
          onBuy && (
            <button
              type="button"
              onClick={() => onBuy(l)}
              className="h-11 rounded-sm bg-ok font-bold text-white transition hover:brightness-110"
              aria-label={t('Mua tin {{id}}', { id: l.id })}
            >
              {l.allowPartial ? t('Mua') : t('Mua cả {{qty}} vé', { qty: l.qty })}
            </button>
          )
        )}
      </div>
    </article>
  )
}
