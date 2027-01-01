import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, X } from 'lucide-react'
import { categories, languages, mainNav, moreNav } from '@/constants/navigation'
import { useEscapeKey, useLockBodyScroll } from '@/hooks'
import { cn } from '@/utils/utils'
import AuthButton from '@/components/auth/AuthButton'
import IconButton from '@/components/common/IconButton'
import Logo from '@/components/common/Logo'
import PendingDot from '../PendingDot'
import { CategoryPill } from './CategoryBar'
import SearchBar from './SearchBar'

/** Drawer trượt từ phải cho mobile / tablet (< lg) */
export default function MobileMenu({ open, onClose, lang, onLangChange, activeCategory, query, onCategoryChange, onSearch }) {
  const { t } = useTranslation()
  useLockBodyScroll(open)
  useEscapeKey(onClose, open)

  return (
    <div className={cn('fixed inset-0 z-50 lg:hidden', !open && 'pointer-events-none')} inert={!open}>
      {/* overlay */}
      <div
        onClick={onClose}
        className={cn(
          'absolute inset-0 bg-ink/50 transition-opacity duration-300',
          open ? 'opacity-100' : 'opacity-0',
        )}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t('Menu điều hướng')}
        className={cn(
          'absolute right-0 top-0 flex h-full w-[88%] max-w-sm flex-col border-l-2 border-line bg-bg',
          'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b-2 border-line px-5">
          <Logo />
          <IconButton label={t('Đóng menu')} onClick={onClose}>
            <X className="size-5" />
          </IconButton>
        </div>

        <div className="flex-1 space-y-8 overflow-y-auto px-5 py-6">
          <SearchBar
            className="md:hidden"
            value={query}
            onPick={onClose}
            onSubmit={(q) => {
              onSearch?.(q)
              onClose()
            }}
          />

          <nav aria-label={t('Điều hướng chính')}>
            <ul>
              {[...mainNav, ...moreNav].map((item) => (
                <li key={item.href} className="border-b border-dashed border-line">
                  <Link
                    to={item.href}
                    onClick={onClose}
                    className="group flex items-center justify-between py-3.5 font-display text-2xl font-medium tracking-tight transition-colors hover:text-accent"
                  >
                    <span className="flex items-center gap-2">{t(item.label)}{item.href === '/ve-cua-toi' && <PendingDot />}</span>
                    <ArrowUpRight className="size-5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.1em] text-muted">{t('Danh mục')}</p>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <CategoryPill
                  key={c.id}
                  category={c}
                  active={activeCategory === c.id}
                  onClick={() => {
                    onCategoryChange(activeCategory === c.id ? null : c.id)
                    onClose()
                  }}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.1em] text-muted">{t('Ngôn ngữ')}</p>
            <div className="flex gap-2">
              {languages.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  aria-pressed={lang === l.code}
                  onClick={() => onLangChange(l.code)}
                  className={cn(
                    'press h-9 rounded-sm border px-3 tabular-nums text-xs font-semibold',
                    lang === l.code ? 'border-ink bg-ink text-bg' : 'border-line bg-surface',
                  )}
                >
                  {l.code}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="shrink-0 border-t-2 border-line p-5">
          <AuthButton variant="block" className="w-full" onAction={onClose} />
        </div>
      </aside>
    </div>
  )
}
