import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/utils'

/**
 * Nhóm tab dạng nút: "Sắp mở bán | Mới mở bán", "Cuối tuần này | Tháng này"…
 * Tab active: chữ đậm + gạch chân đen. Hỗ trợ phím ← → theo chuẩn WAI-ARIA.
 *
 * <Tabs items={[{ id: 'a', label: 'A' }]} value={tab} onChange={setTab} />
 */
export default function Tabs({ items, value, onChange, size = 'md', label, className }) {
  const { t } = useTranslation()
  const listRef = useRef(null)

  const onKeyDown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const i = items.findIndex((it) => it.id === value)
    let next = i
    if (e.key === 'ArrowRight') next = (i + 1) % items.length
    if (e.key === 'ArrowLeft') next = (i - 1 + items.length) % items.length
    if (e.key === 'Home') next = 0
    if (e.key === 'End') next = items.length - 1
    onChange(items[next].id)
    listRef.current?.querySelectorAll('[role="tab"]')[next]?.focus()
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label && t(label)}
      onKeyDown={onKeyDown}
      className={cn('flex flex-wrap gap-x-6 gap-y-1 border-b border-line', className)}
    >
      {items.map((tab) => {
        const active = tab.id === value
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={cn(
              '-mb-px whitespace-nowrap border-b-2 font-medium transition-colors',
              size === 'sm' ? 'h-11 min-w-11 px-1 text-xs md:h-8' : 'h-11 min-w-11 px-1 text-sm',
              active ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {t(tab.label)}
            {tab.count != null && <span aria-hidden className="ml-1.5 text-xs font-normal text-muted tabular-nums">{tab.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
