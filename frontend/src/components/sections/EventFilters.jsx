import { useId, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { DAYS, PRICES, STATUSES, countFilters } from '@/utils/eventFilter'
import { cn } from '@/utils/utils'
import Button from '@/components/common/Button'
import DateInput from '@/components/common/DateInput'

const control = 'h-11 w-full min-w-0 rounded-sm border bg-surface px-3 text-sm outline-none focus:border-accent'

function Field({ label, children }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{label}</span>
      {children}
    </label>
  )
}

/** Thanh lọc trang danh sách sự kiện: ngày, giá, thành phố, trạng thái. Điện thoại: thu vào nút "Bộ lọc". onChange(phần thay đổi) */
export default function EventFilters({ value, cities, onChange }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const count = countFilters(value)

  const select = (key, label, all, options) => (
    <Field label={t(label)}>
      <select
        value={value[key]}
        onChange={(e) => onChange({ [key]: e.target.value })}
        className={cn(control, value[key] ? 'border-accent font-semibold' : 'border-line')}
      >
        <option value="">{t(all)}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {t(o.label)}
          </option>
        ))}
      </select>
    </Field>
  )
  const dateInput = (key, label) => (
    <Field label={t(label)}>
      <DateInput value={value[key]} onChange={(v) => onChange({ [key]: v })} className={cn(control, 'border-line')} />
    </Field>
  )

  return (
    <div className="mb-6">
      <Button variant="light" className="md:hidden" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
        <SlidersHorizontal className="size-4" /> {t('Bộ lọc')}
        {count > 0 && <span className="grid size-5 place-items-center rounded-full bg-accent text-[11px] text-white">{count}</span>}
      </Button>
      <div id={panelId} role="group" aria-label={t('Bộ lọc')} className={cn('mt-3 grid-cols-2 gap-3 md:mt-0 md:grid md:grid-cols-4 md:gap-4', open ? 'grid' : 'hidden')}>
        {select('day', 'Ngày diễn', 'Mọi ngày', DAYS)}
        {select('price', 'Giá vé từ', 'Mọi giá', PRICES)}
        {select('city', 'Thành phố', 'Mọi thành phố', cities.map((c) => ({ id: c, label: c })))}
        {select('status', 'Trạng thái', 'Mọi trạng thái', STATUSES)}
        {value.day === 'tu-chon' && (
          <>
            {dateInput('from', 'Từ ngày')}
            {dateInput('to', 'Đến ngày')}
          </>
        )}
      </div>
    </div>
  )
}
