import { useEffect } from 'react'
import { ArrowLeft, CalendarDays, ChevronsRight, MapPin, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatShow, priceGroups } from '@/utils/eventFormat'
import { formatVND, seatCode } from '@/utils/format'
import { cn } from '@/utils/utils'
import { useTranslation } from 'react-i18next'

const SOLD_COLOR = '#4b5a50'

/**
 * Bước chọn vé TOÀN MÀN HÌNH (kiểu Ticketbox): trái = sơ đồ lấp kín, phải = thông tin suất diễn, bảng giá,
 * vé đã chọn và nút tiếp tục. Chỉ lo bố cục — mọi trạng thái nằm ở BookingPage (dễ thay giao diện sau này).
 * timer = đồng hồ chọn vé (phòng chờ); onBack = trả chỗ khi bấm Trở về. children = sơ đồ; panels = khung chọn khu / ghế của sơ đồ kiểu cũ (không phải vector), hiện trong cột phải.
 */
export default function FullscreenPicker({
  event, show, backTo, title, hint, shows, onShowChange, tiers, highlight, onHover, onPick,
  lines, count, total, buttonLabel, onContinue, onRemoveLine, panels, timer, onBack, children,
}) {
  const { t } = useTranslation()
  // khoá cuộn trang phía sau trong lúc mở
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const groups = priceGroups(tiers)
  const openShows = shows.filter((s) => !s.closed)

  return (
    <div role="region" aria-label={t('Chọn vé')} className="fixed inset-x-0 bottom-0 top-[var(--hold-bar,0px)] z-[55] flex flex-col bg-[#0f1a14] text-bg lg:flex-row">
      {/* ---------- Sơ đồ ---------- */}
      <div className="relative flex h-[58dvh] min-h-0 flex-col lg:h-auto lg:flex-1">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 bg-gradient-to-b from-[#0f1a14] via-[#0f1a14]/80 to-transparent px-4 pb-6 pt-3">
          <Link to={backTo} onClick={onBack} className="pointer-events-auto inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-bold text-bg hover:text-white">
            <ArrowLeft className="size-5" /> {t('Trở về')}
          </Link>
          <div className="text-center">
            <p className="text-base text-bg sm:text-lg font-semibold">{title}</p>
            <p className="text-xs text-bg/80 max-sm:hidden sm:text-sm">{hint}</p>
          </div>
          <span className="flex min-w-16 justify-end">{timer}</span>
        </div>
        <div className="min-h-0 flex-1">{children}</div>
      </div>

      {/* ---------- Cột phải ---------- */}
      <aside className="flex min-h-0 flex-1 flex-col border-t border-bg/10 bg-[#17261e] lg:w-[400px] lg:flex-none lg:border-l lg:border-t-0">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="border-b border-bg/10 p-5">
            <h1 className="font-display text-lg font-medium leading-snug">{event.title}</h1>
            <p className="mt-3 flex items-center gap-2 text-sm text-bg/85">
              <CalendarDays className="size-4 shrink-0 text-bg/70" /> {formatShow(show)}
            </p>
            <p className="mt-2 flex items-start gap-2 text-sm text-bg/85">
              <MapPin className="mt-0.5 size-4 shrink-0 text-[#8fd6ac]" /> {[event.venue, event.city].filter(Boolean).join(' · ')}
            </p>
            {openShows.length > 1 && (
              <label className="mt-3 block">
                <span className="mb-1 block text-[11px] font-semibold tracking-[0.1em] text-bg/60 uppercase">{t('SUẤT DIỄN')}</span>
                <select
                  aria-label={t('Chọn suất diễn')}
                  className="h-9 w-full rounded-sm border border-bg/20 bg-[#0f1a14] px-2 text-sm text-bg outline-none focus:border-bg"
                  value={show.id}
                  onChange={(e) => onShowChange(e.target.value)}
                >
                  {openShows.map((s) => (
                    <option key={s.id} value={s.id}>
                      {formatShow(s)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <section className="p-5" onMouseLeave={() => onHover?.(null)}>
            <h2 className="mb-1 text-sm font-medium">{t('Giá vé')}</h2>
            <p className="mb-3 text-xs text-bg/70">{t('Lưu ý: Bạn chỉ có thể chọn vé trong 1 khu vực')}</p>
            <ul className="space-y-1">
              {groups.map((g) => {
                const active = highlight === g.id
                const sold = g.remaining === 0
                return (
                  <li key={g.id}>
                    <button
                      type="button"
                      disabled={sold}
                      aria-pressed={active}
                      onMouseEnter={() => onHover?.(g.id)}
                      onFocus={() => onHover?.(g.id)}
                      onBlur={() => onHover?.(null)}
                      onClick={() => onPick?.(g.id)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-sm px-2 py-1.5 text-left text-xs transition-colors disabled:cursor-default',
                        active ? 'bg-bg/10' : 'enabled:hover:bg-bg/5',
                      )}
                    >
                      <span className="h-4 w-8 shrink-0 rounded-sm" style={{ background: sold ? SOLD_COLOR : g.color }} />
                      <span className={cn('min-w-0 flex-1 truncate font-semibold uppercase', sold && 'line-through opacity-40')}>{g.label}</span>
                      <span className={cn('tabular-nums font-semibold', sold ? 'text-bg/40' : 'text-[#8fd6ac]')}>{sold ? t('Hết vé') : formatVND(g.price)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          {panels && <div className="space-y-4 px-5 pb-5 text-ink">{panels}</div>}

          {lines.length > 0 && (
            <section className="border-t border-bg/10 p-5">
              <h2 className="mb-2 text-sm font-medium">{t('Vé đã chọn')}</h2>
              <ul className="space-y-2 text-sm">
                {lines.map((l) => (
                  <li key={l.tierId} className="flex items-start gap-2">
                    <span className="mt-1 size-3 shrink-0 rounded-sm" style={{ background: l.color }} />
                    <span className="min-w-0 flex-1">
                      {l.name} <span className="text-bg/60">× {l.qty}</span>
                      {l.seats?.length > 0 && <span className="block text-xs text-bg/60">{t('Ghế')} {l.seats.map(seatCode).join(', ')}</span>}
                    </span>
                    <span className="tabular-nums text-xs font-semibold">{formatVND(l.price * l.qty)}</span>
                    {onRemoveLine && (
                      <button type="button" aria-label={t('Bỏ vé {{name}}', { name: l.name })} className="text-bg/50 hover:text-white" onClick={() => onRemoveLine(l)}>
                        <X className="size-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="border-t border-bg/10 p-4">
          {count > 0 && (
            <p className="mb-2 flex items-baseline justify-between text-sm">
              <span className="text-bg/70">{count} {t('vé')}</span>
              <span className="font-display text-xl font-medium text-[#8fd6ac]">{formatVND(total)}</span>
            </p>
          )}
          <button
            type="button"
            disabled={count === 0}
            onClick={onContinue}
            className="flex h-12 w-full items-center justify-center gap-1.5 rounded-sm bg-ok font-bold text-bg transition hover:brightness-110 disabled:bg-bg/15 disabled:text-bg/50"
          >
            {buttonLabel} <ChevronsRight className="size-4" />
          </button>
        </div>
      </aside>
    </div>
  )
}
