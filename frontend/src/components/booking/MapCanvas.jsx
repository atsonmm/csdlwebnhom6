import { useState } from 'react'
import { Loader2, Minus, Plus, RotateCcw } from 'lucide-react'
import { cn } from '@/utils/utils'
import { useTranslation } from 'react-i18next'

const ZOOMS = [1, 1.25, 1.5, 1.75, 2, 2.5]

/** Khung nền tối chứa sơ đồ, có nút phóng to / thu nhỏ; kéo thanh cuộn để di chuyển */
export default function MapCanvas({ title, subtitle, legend, minWidth = 0, loading, children }) {
  const { t } = useTranslation()
  const [zi, setZi] = useState(0)
  const zoom = ZOOMS[zi]

  const btn =
    'grid size-9 place-items-center rounded-full border border-bg/40 bg-dark text-bg transition hover:bg-bg hover:text-ink disabled:pointer-events-none disabled:opacity-30'

  return (
    <div className="overflow-hidden rounded-sm border border-line bg-ink text-bg">
      <div className="border-b border-bg/10 px-4 py-3 text-center">
        <p className="text-lg text-bg font-semibold">{title}</p>
        {subtitle && <p className="text-xs text-bg/70">{subtitle}</p>}
        {legend && <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">{legend}</div>}
      </div>

      <div className="relative">
        <div className="absolute left-3 top-3 z-10 flex flex-col gap-2">
          <button type="button" aria-label={t('Phóng to')} className={btn} disabled={zi === ZOOMS.length - 1} onClick={() => setZi((i) => i + 1)}>
            <Plus className="size-4" />
          </button>
          <button type="button" aria-label={t('Về kích thước ban đầu')} className={btn} disabled={zi === 0} onClick={() => setZi(0)}>
            <RotateCcw className="size-4" />
          </button>
          <button type="button" aria-label={t('Thu nhỏ')} className={btn} disabled={zi === 0} onClick={() => setZi((i) => i - 1)}>
            <Minus className="size-4" />
          </button>
        </div>

        {loading && (
          <div className="absolute inset-0 z-20 grid place-items-center bg-ink/70">
            <Loader2 className="size-8 animate-spin text-bg" />
          </div>
        )}

        <div className="max-h-[72vh] overflow-auto overscroll-contain">
          <div
            className={cn('px-4 py-5 pl-16 transition-[width] duration-300 sm:px-8 sm:pl-16')}
            style={{ width: `${zoom * 100}%`, minWidth: minWidth * zoom }}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
