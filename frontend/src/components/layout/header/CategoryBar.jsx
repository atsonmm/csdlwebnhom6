import { Repeat } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { categories } from '@/constants/navigation'
import { cn } from '@/utils/utils'

/** Một mục danh mục dạng chữ, mục đang chọn gạch chân đen — dùng lại trong MobileMenu */
export function CategoryPill({ category, active, onClick, className }) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'relative h-12 min-w-11 whitespace-nowrap px-0.5 text-sm transition-colors',
        active
          ? 'font-semibold text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-ink'
          : 'text-ink-2 hover:text-ink',
        className,
      )}
    >
      {t(category.label)}
    </button>
  )
}
/** Đang ở trang của MỘT sự kiện (/su-kien/:slug hoặc /su-kien/:slug/ban-lai) → { slug, resale } */
const EVENT_PATH = /^\/su-kien\/([^/]+)(\/ban-lai)?\/?$/
export function eventFromPath(pathname) {
  const m = EVENT_PATH.exec(pathname)
  return m ? { slug: m[1], resale: Boolean(m[2]) } : null
}

/**
 * Hàng danh mục dưới header.
 * Mobile: cuộn ngang (tràn mép màn hình); ≥sm: wrap.
 * Mục "Vé bán lại" chỉ hiện khi đang xem một sự kiện cụ thể → trang vé bán lại của sự kiện đó.
 */
export default function CategoryBar({ active, onChange }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const ev = eventFromPath(pathname)
  return (
    <nav aria-label={t('Danh mục sự kiện')} className="-mx-4 overflow-x-auto border-t border-line px-4 no-scrollbar sm:mx-0 sm:px-0">
      <ul className="flex w-max items-center gap-6 sm:w-auto sm:flex-wrap md:gap-8">
        <li>
          <CategoryPill category={{ id: 'all', label: 'Tất cả' }} active={active === 'all'} onClick={() => onChange(null)} />
        </li>
        {categories.map((c) => (
          <li key={c.id}>
            <CategoryPill
              category={c}
              active={active === c.id}
              onClick={() => onChange(active === c.id ? null : c.id)}
            />
          </li>
        ))}
        {ev && (
          <li>
            <Link
              to={`/su-kien/${ev.slug}/ban-lai`}
              aria-current={ev.resale ? 'page' : undefined}
              className={cn(
                'relative flex h-12 min-w-11 items-center gap-2 whitespace-nowrap px-0.5 text-sm',
                'transition-colors',
                ev.resale ? 'font-semibold text-ok after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-ok' : 'text-ok hover:text-ink',
              )}
            >
              <Repeat aria-hidden className="size-3.5" />
              {t('Vé bán lại')}
            </Link>
          </li>
        )}
      </ul>
    </nav>
  )
}
