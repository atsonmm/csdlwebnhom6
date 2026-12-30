import { CalendarCheck, CalendarClock, Flame, Lock, Sparkles, Ticket, TicketX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { saleLabel } from '@/utils/cards'
import { cn } from '@/utils/utils'

/** Màu + biểu tượng của từng tình trạng bán (saleState từ máy chủ). Đỏ chỉ dành cho hết vé. */
const STYLES = {
  new: ['bg-accent text-white', Sparkles],
  'on-sale': ['bg-accent text-white', Ticket],
  coming: ['bg-surface text-ink', CalendarClock],
  low: ['bg-low text-white', Flame],
  'sold-out': ['bg-sold text-white', TicketX],
  closed: ['bg-ink text-bg', Lock],
  ended: ['bg-ink text-bg', CalendarCheck],
}

/** Nhãn tình trạng bán. size: 'lg' trên ảnh lớn, 'sm' trên thẻ nhỏ. `label` ghi đè chữ mặc định. */
export default function EventBadge({ state, label, size = 'lg', className }) {
  useTranslation() // vẽ lại khi đổi ngôn ngữ
  const [tone, Icon] = STYLES[state] ?? STYLES['on-sale']
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center whitespace-nowrap rounded-sm font-bold uppercase tracking-[0.05em] shadow-[0_3px_12px_rgb(0_0_0/0.35)]',
        size === 'lg' ? 'gap-1.5 px-3 py-2 text-sm' : 'gap-1 px-2 py-1.5 text-xs',
        tone,
        className,
      )}
    >
      <Icon className={size === 'lg' ? 'size-4' : 'size-3.5'} strokeWidth={2.25} aria-hidden />
      {label ?? saleLabel(state)}
    </span>
  )
}
