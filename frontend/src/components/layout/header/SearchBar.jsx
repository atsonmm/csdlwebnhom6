import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { History, Search, TrendingUp, X } from 'lucide-react'
import { trendingSearches } from '@/constants/navigation'
import { useClickOutside } from '@/hooks'
import { useEventSuggestions } from '@/hooks/useEventSuggestions'
import { toTicketCard } from '@/utils/cards'
import { slugPath } from '@/utils/eventFormat'
import { addSearch, clearSearches, readSearches, removeSearch } from '@/utils/searchHistory'
import { cn } from '@/utils/utils'

/**
 * Ô tìm kiếm có popover gợi ý: chưa gõ → từ khoá tìm gần đây và phổ biến; đang gõ → sự kiện thật khớp với chữ đã gõ.
 * value: từ khoá đang tìm (trên địa chỉ trang) — ô nhập đổi theo khi nó đổi, vd. bấm Back.
 * onSubmit(query) được gọi khi nhấn Enter hoặc chọn từ khoá.
 * onPick() được gọi khi chọn thẳng một sự kiện (để nơi chứa đóng menu lại).
 */
export default function SearchBar({ className, autoFocus = false, value = '', onSubmit, onPick }) {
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

  const navigate = useNavigate()
  const term = query.trim()
  const events = useEventSuggestions(query, open).map(toTicketCard)
  // Dòng đang chọn bằng phím mũi tên: 0…n-1 là sự kiện, n là "Xem tất cả kết quả", -1 là chưa chọn
  const [active, setActive] = useState(-1)
  useEffect(() => setActive(-1), [query, open, events.length])
  // Đọc lại mỗi lần mở: header có nhiều ô tìm kiếm (máy tính, điện thoại, menu) dùng chung một lịch sử
  const [recent, setRecent] = useState([])
  useEffect(() => {
    if (open) setRecent(readSearches())
  }, [open])
  // Nút vừa bấm biến mất khỏi danh sách → trả con trỏ về ô nhập
  const forget = (list) => {
    setRecent(list)
    inputRef.current?.focus()
  }
  const optionId = (i) => `${panelId}-${i}`

  // Chọn thẳng một sự kiện cũng là một lần tìm → lưu tên sự kiện vào lịch sử
  const pick = (title) => {
    addSearch(title)
    setOpen(false)
    inputRef.current?.blur()
    onPick?.()
  }

  const submit = (text) => {
    const v = text.trim()
    if (!v) return
    addSearch(v)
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
          if (events[active]) {
            navigate(slugPath(events[active].slug))
            pick(events[active].title)
          } else submit(query)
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
          aria-activedescendant={active >= 0 ? optionId(active) : undefined}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false)
              inputRef.current?.blur()
            } else if (events.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
              e.preventDefault()
              const rows = events.length + 1
              setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % rows : i <= 0 ? rows - 1 : i - 1))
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
          {!term && recent.length > 0 && (
            <div className="mb-4 border-b border-line pb-3">
              <div className="mb-1 flex items-center justify-between gap-3">
                <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-muted">
                  <History className="size-3.5" aria-hidden />
                  {t('Tìm gần đây')}
                </p>
                <button type="button" onClick={() => forget(clearSearches())} className="py-1 text-xs font-medium text-muted underline-offset-2 hover:text-ink hover:underline">
                  {t('Xoá tất cả')}
                </button>
              </div>
              <ul className="-mx-2">
                {recent.map((s) => (
                  <li key={s} className="flex items-center rounded-sm transition-colors hover:bg-line/60">
                    <button type="button" onClick={() => submit(s)} className="min-w-0 flex-1 truncate p-2 text-left text-sm">
                      {s}
                    </button>
                    <button
                      type="button"
                      aria-label={t('Xoá “{{query}}” khỏi lịch sử', { query: s })}
                      onClick={() => forget(removeSearch(s))}
                      className="grid size-9 shrink-0 place-items-center text-muted hover:text-ink"
                    >
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="mb-3 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-muted">
            <TrendingUp className="size-3.5" aria-hidden />
            {term ? t('Gợi ý') : t('Tìm kiếm phổ biến')}
          </p>
          {!term ? (
            <ul className="flex flex-wrap gap-2">
              {trendingSearches.map((s) => (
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
          ) : events.length > 0 ? (
            <div role="listbox" aria-label={t('Gợi ý')} className="-mx-2 -mb-2">
              {events.map((e, i) => (
                <Link
                  key={e.slug}
                  id={optionId(i)}
                  role="option"
                  aria-selected={active === i}
                  to={slugPath(e.slug)}
                  onClick={() => pick(e.title)}
                  className={cn('flex items-center gap-3 rounded-sm p-2 transition-colors hover:bg-line/60', active === i && 'bg-line/60')}
                >
                  {e.wide ? <img src={e.wide} alt="" className="h-11 w-16 shrink-0 rounded-sm object-cover" /> : <span className="h-11 w-16 shrink-0 rounded-sm bg-line" />}
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{e.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {e.date} · {e.city}
                      {e.state === 'ended' && ` · ${t('Đã diễn ra')}`}
                    </span>
                  </span>
                </Link>
              ))}
              <button
                type="button"
                id={optionId(events.length)}
                role="option"
                aria-selected={active === events.length}
                onClick={() => submit(query)}
                className={cn('mt-1 block w-full truncate rounded-sm p-2 text-left text-sm font-semibold text-accent transition-colors hover:bg-line/60', active === events.length && 'bg-line/60')}
              >
                {t('Xem tất cả kết quả cho “{{query}}”', { query: term })}
              </button>
            </div>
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
