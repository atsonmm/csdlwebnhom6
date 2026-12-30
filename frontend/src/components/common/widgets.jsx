import { useState } from 'react'
import { cn } from '@/utils/utils'

/* ==================== Thẻ số liệu ==================== */
const TONES = {
  paper: 'bg-surface text-ink',
  cobalt: 'bg-accent text-bg',
  tomato: 'bg-accent text-bg',
  forest: 'bg-ok text-bg',
}

export function StatCard({ eyebrow, value, note, tone = 'paper' }) {
  return (
    <div className={cn('rounded-sm border border-line p-5 transition-transform duration-200 hover:-translate-y-1', TONES[tone])}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em]">{eyebrow}</p>
      <div aria-hidden className="mb-3 mt-2.5 border-t-2 border-dashed border-current opacity-70" />
      <p className="font-display text-[40px] font-medium leading-none tracking-tight sm:text-5xl">{value}</p>
      <p className="mt-3 text-sm font-semibold">{note}</p>
    </div>
  )
}

/* ==================== Con dấu trạng thái ==================== */
const STAMPS = {
  forest: 'border-ok text-ok',
  cobalt: 'border-accent text-accent',
  tomato: 'border-danger text-danger',
  amber: 'border-[#a87400] text-[#a87400]',
  muted: 'border-line text-muted',
  ink: 'border-line text-ink',
}

export function Stamp({ tone = 'forest', className, children }) {
  return (
    <span className={cn('inline-block whitespace-nowrap rounded-sm border bg-surface px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.1em]', STAMPS[tone], className)}>
      {children}
    </span>
  )
}

/* ==================== Khung panel ==================== */
export function Panel({ title, action, className, children }) {
  return (
    <section className={cn('min-w-0 rounded-sm border border-line bg-surface p-5 sm:p-7', className)}>
      {(title || action) && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="font-display text-2xl font-medium tracking-tight sm:text-[28px]">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

/* ==================== Nút chuyển chế độ (Doanh thu | Số vé) ==================== */
export function Toggle({ items, value, onChange }) {
  return (
    <div role="tablist" className="flex flex-wrap gap-2">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={value === it.id}
          onClick={() => onChange(it.id)}
          className={cn('press h-11 whitespace-nowrap rounded-sm border border-line px-3.5 text-sm font-bold md:h-9', value === it.id ? 'bg-ink text-bg' : 'bg-surface')}
        >
          {it.label}
        </button>
      ))}
    </div>
  )
}

/* ==================== Biểu đồ cột (7 ngày) ==================== */
export function BarChart({ data, valueKey, format, emptyText = 'Chưa có dữ liệu' }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(0, ...data.map((d) => d[valueKey]))
  const labelOf = (d) => d.label ?? d.day
  // Nhiều cột (báo cáo 30–90 ngày): thưa nhãn trục, chỉ ghi số ở cột cao nhất / cột đang rê chuột
  const dense = data.length > 12
  const labelStep = Math.ceil(data.length / 12)
  // Toàn 0 → không vẽ cột (tránh chia cho 0 ra NaN)
  if (max === 0) {
    return <p className="grid h-64 place-items-center rounded-sm border border-dashed border-line text-sm text-muted sm:h-72">{emptyText}</p>
  }

  return (
    <div className="relative">
      <div className={cn('flex h-64 items-end border-b-[3px] border-line sm:h-72', dense ? 'gap-0.5 sm:gap-1' : 'gap-1.5 sm:gap-5')}>
        {data.map((d, i) => {
          const v = d[valueKey]
          const top = v === max
          return (
            <div
              key={d.date ?? d.day}
              className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              {(!dense || top || hover === i) && (
                <span className={cn('mb-1.5 whitespace-nowrap tabular-nums text-[11px] font-semibold transition-colors sm:text-xs', hover === i && 'text-accent')}>{format(v)}</span>
              )}
              <div
                className={cn(
                  'w-full max-w-[72px] rounded-t-sm border border-b-0 border-line transition-[height,filter] duration-500 ease-out group-hover:brightness-110',
                  top ? 'bg-accent' : 'bg-accent/45',
                )}
                style={{ height: `${(v / max) * 85}%` }}
                title={`${labelOf(d)}: ${format(v)}`}
              />
            </div>
          )
        })}
      </div>
      <div className={cn('mt-2 flex', dense ? 'gap-0.5 sm:gap-1' : 'gap-1.5 sm:gap-5')}>
        {data.map((d, i) => (
          <span key={d.date ?? d.day} className={cn('flex min-w-0 flex-1 justify-center whitespace-nowrap tabular-nums text-[11px] font-semibold sm:text-xs', dense && i % (labelStep * 2) !== 0 && 'max-sm:invisible')}>
            {!dense || i % labelStep === 0 ? labelOf(d) : ''}
          </span>
        ))}
      </div>
    </div>
  )
}

/* ==================== Bục vinh danh ==================== */
export function Leaderboard({ items, label, format = (v) => `${v}tr` }) {
  const max = Math.max(...items.map((i) => i.value))
  return (
    <ol aria-label={label} className="space-y-4">
      {items.map((it, i) => (
        <li key={it.name} className="group flex items-center gap-4">
          <span className="w-6 font-display text-3xl font-medium">{it.rank ?? i + 1}</span>
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="truncate text-sm font-semibold">{it.name}</span>
              <span className="tabular-nums text-sm font-semibold">{format(it.value)}</span>
            </div>
            <div className={cn('h-4 rounded-sm border border-line transition-[width] duration-700 group-hover:brightness-110', it.color)} style={{ width: `${max ? (it.value / max) * 100 : 0}%` }} />
          </div>
        </li>
      ))}
    </ol>
  )
}

/* ==================== Thanh tiến độ ==================== */
export function Progress({ value, className, barClass = 'bg-ink' }) {
  return (
    <div className={cn('h-4 overflow-hidden rounded-full border border-line bg-surface', className)}>
      <div className={cn('h-full transition-[width] duration-700', barClass)} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  )
}
