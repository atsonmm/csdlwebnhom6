import { Check } from 'lucide-react'
import { cn } from '@/utils/utils'

export const STEPS = ['Thông tin sự kiện', 'Thời gian & Loại vé', 'Cài đặt', 'Thông tin thanh toán']

/**
 * Thanh 4 bước kiểu Ticketbox (nằm ngang, gạch chân bước hiện tại).
 * reachable(i): bấm được để nhảy tới bước i; done(i): đã qua → dấu ✓.
 */
export default function Stepper({ current, done, reachable, onPick, actions }) {
  return (
    <div className="-mx-4 border-b border-line bg-bg/95 px-4 backdrop-blur sm:-mx-6 sm:px-6 lg:sticky lg:top-0 lg:z-30 lg:-mx-10 lg:px-10">
      <div className="flex items-center gap-3 py-3 sm:max-lg:flex-col sm:max-lg:items-stretch">
        <ol aria-label="Các bước tạo sự kiện" className="flex min-w-0 flex-1 gap-1 sm:grid sm:grid-cols-4 sm:gap-2">
          {STEPS.map((label, i) => {
            const active = i === current
            const ok = done(i) && !active
            return (
              <li key={label} className={cn(active ? 'min-w-0 flex-1' : 'shrink-0')}>
                <button
                  type="button"
                  disabled={!reachable(i)}
                  aria-current={active ? 'step' : undefined}
                  onClick={() => onPick(i)}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-2.5 rounded-sm border px-1.5 py-2 text-left sm:px-3 text-sm font-bold transition',
                    active ? 'border-accent bg-accent/10' : 'border-transparent hover:border-ink',
                    'disabled:cursor-not-allowed disabled:opacity-50',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-7 shrink-0 place-items-center rounded-full border border-line tabular-nums text-xs',
                      ok ? 'bg-ok text-bg' : active ? 'bg-ink text-bg' : 'bg-surface',
                    )}
                  >
                    {ok ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                  </span>
                  {/* Điện thoại: chỉ hiện tên bước đang đứng, các bước khác còn số */}
                  <span className={cn('leading-tight', !active && 'max-sm:sr-only')}>{label}</span>
                </button>
              </li>
            )
          })}
        </ol>
        <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
      </div>
    </div>
  )
}
