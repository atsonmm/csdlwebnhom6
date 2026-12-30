import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { inputCls } from '@/pages/Organizer/create/ui'
import { cn } from '@/utils/utils'

/** Ô số tiền cỡ lớn, tự tách hàng nghìn, kèm nút rút hết */
export default function AmountField({ label, value, max, error, hint, onChange }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-bold">
          {label}
        </label>
        <button type="button" onClick={() => onChange(max)} className="min-h-11 text-sm font-semibold text-accent underline underline-offset-4">
          {t('Rút tất cả')}
        </button>
      </div>
      <div className="relative">
        <input
          id={id}
          className={cn(inputCls, 'h-20 pr-14 text-4xl! font-semibold tabular-nums aria-invalid:border-danger')}
          inputMode="numeric"
          autoComplete="off"
          value={value ? value.toLocaleString('vi-VN') : ''}
          placeholder="0"
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-ghi-chu`}
          onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '').slice(0, 12)))}
        />
        <span aria-hidden className="pointer-events-none absolute top-1/2 right-5 -translate-y-1/2 text-2xl text-muted">
          ₫
        </span>
      </div>
      <p id={`${id}-ghi-chu`} className={cn('mt-2 text-sm', error ? 'font-semibold text-danger' : 'text-muted')}>
        {error || hint}
      </p>
    </div>
  )
}
