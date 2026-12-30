import { Check, Minus, Plus } from 'lucide-react'
import { formatShow } from '@/utils/eventFormat'
import { formatVND, seatCode } from '@/utils/format'
import { cn } from '@/utils/utils'
import { useTranslation } from 'react-i18next'

/* ==================== Thanh bước ==================== */
export function Steps({ step }) {
  const { t } = useTranslation()
  const items = ['Chọn vé', 'Bảng câu hỏi', 'Thanh toán', 'Hoàn tất']
  return (
    <ol className="flex items-center gap-2">
      {items.map((label, i) => {
        const n = i + 1
        const state = step > n ? 'done' : step === n ? 'current' : 'todo'
        return (
          <li key={label} aria-current={state === 'current' ? 'step' : undefined} className="flex flex-1 items-center gap-2 last:flex-none">
            <span
              className={cn(
                'grid size-8 shrink-0 place-items-center rounded-full border border-line text-sm font-semibold',
                state === 'done' && 'bg-ok text-bg',
                state === 'current' && 'bg-accent text-white',
                state === 'todo' && 'bg-surface text-muted',
              )}
            >
              {state === 'done' ? <Check className="size-4" strokeWidth={3} /> : n}
            </span>
            <span className={cn('hidden text-sm font-bold sm:block', state === 'todo' && 'text-muted')}>{t(label)}</span>
            {n < items.length && <span className={cn('h-0.5 flex-1 rounded', step > n ? 'bg-ok' : 'bg-ink/15')} />}
          </li>
        )
      })}
    </ol>
  )
}

/* ==================== Bộ tăng giảm số lượng ==================== */
export function Stepper({ value, onChange, max, disabled, label }) {
  const { t } = useTranslation()
  return (
    <div className="flex shrink-0 items-center overflow-hidden rounded-sm border border-line bg-surface text-ink">
      <button type="button" aria-label={t('Bớt 1 vé {{label}}', { label })} disabled={disabled || value === 0} onClick={() => onChange(value - 1)} className="grid size-11 place-items-center md:size-9 transition-colors hover:bg-line disabled:pointer-events-none disabled:opacity-30">
        <Minus className="size-4" />
      </button>
      <span aria-live="polite" className="w-9 border-x-2 border-line text-center text-lg tabular-nums font-semibold">
        {value}
      </span>
      <button type="button" aria-label={t('Thêm 1 vé {{label}}', { label })} disabled={disabled || value >= max} onClick={() => onChange(value + 1)} className="grid size-11 place-items-center md:size-9 transition-colors hover:bg-line disabled:pointer-events-none disabled:opacity-30">
        <Plus className="size-4" />
      </button>
    </div>
  )
}

/* ==================== Chọn suất diễn ==================== */
export function ShowPicker({ shows, value, onChange, disabled }) {
  const { t } = useTranslation()
  if (shows.length < 2) return null
  return (
    <div className="mb-5">
      <p className="mb-2 text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{t('CHỌN SUẤT DIỄN')}</p>
      <div role="radiogroup" className="flex flex-wrap gap-2">
        {shows.map((s) => {
          const active = s.id === value
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled || s.closed}
              onClick={() => onChange(s.id)}
              className={cn(
                'press rounded-sm border border-line px-3 py-2 text-left text-sm disabled:opacity-50',
                active ? 'bg-ink text-bg' : 'bg-surface',
              )}
            >
              <span className="block font-bold">
                {s.startTime} · {s.start.getDate()}/{s.start.getMonth() + 1}
              </span>
              <span className={cn('block text-xs', active ? 'text-bg/70' : 'text-muted')}>{s.closed ? t('Đã diễn') : formatShow(s).split(', ').slice(1, 2)}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ==================== Tóm tắt đơn ==================== */
export function Summary({ event, show, lines, subtotal, discount, total, coupon, sticky = true, children }) {
  const { t } = useTranslation()
  return (
    <aside className={cn('rounded-sm border border-line bg-surface', sticky && 'lg:sticky lg:top-40')}>
      <div className="border-b-2 border-dashed border-line p-5">
        <p className="text-[11px] font-semibold tracking-[0.1em] text-accent uppercase">{t('ĐƠN HÀNG CỦA BẠN')}</p>
        <p className="mt-1.5 font-display text-xl font-medium leading-tight">{event.title}</p>
        <p className="mt-1.5 text-xs text-muted">
          {formatShow(show)}
          <br />
          {event.venue} · {event.city}
        </p>
      </div>
      <div className="space-y-2.5 p-5 text-sm">
        {lines.length === 0 ? (
          <p className="text-muted">{t('Chưa chọn vé nào.')}</p>
        ) : (
          lines.map((l) => (
            <div key={l.tierId}>
              <div className="flex justify-between gap-3">
                <span className="flex items-center gap-2">
                  {l.color && <span className="size-3 shrink-0 rounded-sm border border-line" style={{ background: l.color }} />}
                  <span>
                    {l.name} <span className="text-muted">× {l.qty}</span>
                  </span>
                </span>
                <span className="tabular-nums text-xs font-semibold">{formatVND(l.price * l.qty)}</span>
              </div>
              {l.seats?.length > 0 && <p className="mt-0.5 pl-5 text-xs text-muted">{t('Ghế')} {l.seats.map(seatCode).join(', ')}</p>}
            </div>
          ))
        )}
        {discount > 0 && (
          <div className="flex justify-between gap-3 text-ok">
            <span>{t('Mã')} {coupon?.code}</span>
            <span className="tabular-nums text-xs font-semibold">−{formatVND(discount)}</span>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-3 border-t-2 border-line pt-3">
          <span className="font-bold">{t('Tổng cộng')}</span>
          <span className="font-display text-2xl font-medium text-ok">{formatVND(total)}</span>
        </div>
        {subtotal > 0 && discount === 0 && <p className="text-xs text-muted">{t('Đã bao gồm VAT. Không thu phí dịch vụ.')}</p>}
      </div>
      {children && <div className="border-t-2 border-line p-5">{children}</div>}
    </aside>
  )
}
