import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Search, TrendingUp, X } from 'lucide-react'
import { trendingSearches } from '@/constants/navigation'
import { useClickOutside } from '@/hooks'
import { cn, normalizeVi } from '@/utils/utils'

/**
 * Ô tìm kiếm có popover gợi ý (lọc không dấu).
 * value: từ khoá đang tìm (trên địa chỉ trang) — ô nhập đổi theo khi nó đổi, vd. bấm Back.
 * onSubmit(query) được gọi khi nhấn Enter hoặc chọn gợi ý.
 */
export default function SearchBar({ className, autoFocus = false, value = '', onSubmit }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState(value)
  useEffect(() => setQuery(value), [value])
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const inputRef = useRef(null)
  const inputId = useId()
  const panelId = useId()

  const close = useCallback(() => setOpen(false), [])
  useClickOutside(wrapRef, close, open)

  const q = normalizeVi(query)
  const suggestions = q ? trendingSearches.filter((s) => normalizeVi(s).includes(q)) : trendingSearches

  const submit = (text) => {
    const v = text.trim()
    if (!v) return
    setQuery(v)
    setOpen(false)
    inputRef.current?.blur()
    onSubmit?.(v)
  }

  return (
    <div ref={wrapRef} className={cn('relative', className)}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          submit(query)
        }}
        className="relative"
      >
        <label htmlFor={inputId} className="sr-only">
          {t('Tìm kiếm sự kiện')}
        </label>
        <Search
          aria-hidden
          strokeWidth={2.25}
          className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink/75"
        />
        <input
          ref={inputRef}
          id={inputId}
          type="search"
          value={query}
          autoFocus={autoFocus}
          autoComplete="off"
          placeholder={t('Hôm nay muốn nghe, xem, chạm vào gì?')}
          aria-expanded={open}
          aria-controls={panelId}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false)
              inputRef.current?.blur()
            }
          }}
          className={cn(
            'h-11 w-full rounded-sm border border-line bg-surface pl-11 pr-10 text-sm text-ink outline-none focus:border-accent',
            'placeholder:text-muted transition-shadow duration-200',
            '[&::-webkit-search-cancel-button]:appearance-none',
          )}
        />
        {query && (
          <button
            type="button"
            aria-label={t('Xoá nội dung tìm kiếm')}
            onClick={() => {
              setQuery('')
              inputRef.current?.focus()
            }}
            className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full transition-colors hover:bg-ink/10"
          >
            <X className="size-4" />
          </button>
        )}
      </form>

      {open && (
        <div
          id={panelId}
          className="absolute inset-x-0 top-full z-50 mt-2 animate-pop rounded-sm border border-line bg-surface p-4"
        >
          <p className="mb-3 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-muted">
            <TrendingUp className="size-3.5" aria-hidden />
            {q ? t('Gợi ý') : t('Tìm kiếm phổ biến')}
          </p>
          {suggestions.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => submit(s)}
                    className="rounded-sm border border-line bg-bg px-2.5 py-1 text-xs font-medium transition duration-150 hover:-translate-y-0.5 hover:bg-line"
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">
              <Trans
                i18nKey="Nhấn <kbd>Enter</kbd> để tìm “<b>{{query}}</b>”"
                values={{ query: query.trim() }}
                components={{
                  kbd: <kbd className="rounded border border-line px-1 tabular-nums text-xs" />,
                  b: <span className="font-semibold text-ink" />,
                }}
              />
            </p>
          )}
        </div>
      )}
    </div>
  )
}
