import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import { languages } from '@/constants/navigation'
import { useClickOutside, useEscapeKey } from '@/hooks'
import { cn } from '@/utils/utils'

/** Dropdown "VI ▾" */
export default function LanguageSwitcher({ value, onChange, className }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(ref, close, open)
  useEscapeKey(close, open)

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('Ngôn ngữ: {{value}}', { value })}
        onClick={() => setOpen((o) => !o)}
        className="press flex h-11 min-w-11 items-center justify-center gap-1.5 md:h-10 rounded-sm border border-line bg-surface px-3 tabular-nums text-xs font-semibold"
      >
        {value}
        <span aria-hidden className={cn('text-[11px] transition-transform duration-200', open && '')}>
          ▾
        </span>
      </button>

      {open && (
        <ul
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 w-44 animate-pop overflow-hidden rounded-sm border border-line bg-surface"
        >
          {languages.map((lang) => {
            const active = lang.code === value
            return (
              <li key={lang.code} role="none">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    onChange(lang.code)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-line',
                    active && 'font-semibold',
                  )}
                >
                  <span>
                    <span className="mr-2 tabular-nums text-xs font-semibold">{lang.code}</span>
                    {lang.label}
                  </span>
                  {active && <Check className="size-4" aria-hidden />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
