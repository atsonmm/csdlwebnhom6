import { useEffect, useMemo, useRef } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { categories } from '@/constants/navigation'
import { useEvents } from '@/hooks/useEvent'
import { toTicketCard } from '@/utils/cards'
import { PAGE_SIZE, SORTS, countFilters, filterEvents, readEventFilter, sortEvents } from '@/utils/eventFilter'
import TicketCard from '@/components/cards/TicketCard'
import Button from '@/components/common/Button'
import { skeletonCards } from '@/components/common/Skeleton'
import LoadError from '@/components/common/LoadError'
import Section from '@/components/common/Section'
import EventFilters from './EventFilters'

const NO_FILTER = readEventFilter(new URLSearchParams())

/**
 * Danh sách sự kiện của trang /su-kien: theo danh mục, theo từ khoá, hoặc tất cả khi không lọc gì.
 * filter / onFilter: các ô lọc ngày, giá, thành phố, trạng thái — lọc ngay trên danh sách đã tải.
 * Ô sắp xếp luôn hiện, kể cả trên điện thoại; "Xoá bộ lọc" đưa về thứ tự mặc định.
 * Tự cuộn tới khi danh mục hoặc từ khoá thay đổi.
 */
export default function FilterResults({ category, query, filter = NO_FILTER, onFilter = () => {}, onClear }) {
  const { t } = useTranslation()
  const ref = useRef(null)
  const cat = categories.find((c) => c.id === category)
  const { events, loading, error, reload } = useEvents(category ? { category, limit: 200 } : { q: query || '', limit: 200 })

  const results = sortEvents(filterEvents(events, filter), filter.sort)
  const shown = results.slice(0, filter.page * PAGE_SIZE)
  const filtering = Boolean(category || query || countFilters(filter))
  // Thành phố có sự kiện trong danh sách, nhiều sự kiện đứng trước; thành phố trên địa chỉ luôn có mặt để ô chọn hiện đúng
  const cities = useMemo(() => {
    const count = new Map(filter.city ? [[filter.city, 0]] : [])
    for (const e of events) count.set(e.city, (count.get(e.city) || 0) + 1)
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi')).map(([city]) => city)
  }, [events, filter.city])

  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [category, query])

  return (
    <div ref={ref} className="scroll-mt-36">
      <Section
        id="ket-qua"
        className="border-b border-line"
        title={cat ? cat.label : query ? t('Kết quả cho “{{query}}”', { query }) : t('Tất cả sự kiện')}
        action={filtering && (
          <Button variant="outline" size="sm" onClick={onClear} className="shrink-0">
            <X className="size-3.5" /> {t('Xoá bộ lọc')}
          </Button>
        )}
      >
        <EventFilters value={filter} cities={cities} onChange={onFilter} />
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="text-sm text-muted">{loading ? t('Đang tìm…') : !error && t('Tìm thấy {{count}} sự kiện', { count: results.length })}</p>
          <label className="flex items-center gap-2 text-sm text-muted">
            <span className="shrink-0">{t('Sắp xếp')}</span>
            <select
              value={filter.sort}
              onChange={(e) => onFilter({ sort: e.target.value })}
              className="h-11 min-w-0 rounded-sm border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-accent"
            >
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {t(s.label)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {loading ? (
          <div className="grid grid-cols-1 gap-5 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">{skeletonCards('ticket', 8)}</div>
        ) : error ? (
          <LoadError onRetry={reload} />
        ) : results.length ? (
          <>
            <div key={category || query} className="grid animate-pop grid-cols-1 gap-5 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {shown.map((e) => (
                <TicketCard key={e.slug} event={toTicketCard(e)} />
              ))}
            </div>
            {shown.length < results.length && (
              <div className="mt-8 text-center">
                <p className="mb-3 text-sm text-muted">{t('Đang hiện {{shown}} / {{total}} sự kiện', { shown: shown.length, total: results.length })}</p>
                <Button variant="outline" onClick={() => onFilter({ page: filter.page + 1 })}>
                  {t('Xem thêm')}
                </Button>
              </div>
            )}
          </>
        ) : (
          <div className="border border-dashed border-line bg-surface p-8 text-center">
            <p className="font-display text-2xl font-medium">{t('Chưa có sự kiện nào…')}</p>
            <p className="mt-1 text-sm text-muted">{countFilters(filter) ? t('Không có sự kiện khớp bộ lọc. Thử nới bớt điều kiện nhé.') : t('Thử từ khoá khác, hoặc bỏ dấu cũng được nhé.')}</p>
            {filtering && (
              <Button variant="accent" className="mt-4" onClick={onClear}>
                {t('Xoá bộ lọc')}
              </Button>
            )}
          </div>
        )}
      </Section>
    </div>
  )
}
