import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { categories } from '@/constants/navigation'
import { useEvents } from '@/hooks/useEvent'
import { toTicketCard } from '@/utils/cards'
import TicketCard from '@/components/cards/TicketCard'
import Button from '@/components/common/Button'
import Section from '@/components/common/Section'

/**
 * Danh sách sự kiện của trang /su-kien: theo danh mục, theo từ khoá, hoặc tất cả khi không lọc gì.
 * Tự cuộn tới khi bộ lọc thay đổi.
 */
export default function FilterResults({ category, query, onClear }) {
  const { t } = useTranslation()
  const ref = useRef(null)
  const cat = categories.find((c) => c.id === category)
  const { events: results, loading, error } = useEvents(category ? { category, limit: 200 } : { q: query || '', limit: 200 })

  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [category, query])

  return (
    <div ref={ref} className="scroll-mt-36">
      <Section
        id="ket-qua"
        className="border-b border-line"
        title={cat ? cat.label : query ? t('Kết quả cho “{{query}}”', { query }) : t('Tất cả sự kiện')}
        action={(category || query) && (
          <Button variant="outline" size="sm" onClick={onClear} className="shrink-0">
            <X className="size-3.5" /> {t('Xoá bộ lọc')}
          </Button>
        )}
      >
        <p className="-mt-2 mb-5 text-sm text-muted">{loading ? t('Đang tìm…') : error ? t('Không tìm được: {{error}}', { error }) : t('Tìm thấy {{count}} sự kiện', { count: results.length })}</p>
        {loading ? null : results.length ? (
          <div key={category || query} className="grid animate-pop grid-cols-1 gap-5 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {results.map((e) => (
              <TicketCard key={e.slug} event={toTicketCard(e)} />
            ))}
          </div>
        ) : (
          <div className="border border-dashed border-line bg-surface p-8 text-center">
            <p className="font-display text-2xl font-medium">{t('Chưa có sự kiện nào…')}</p>
            <p className="mt-1 text-sm text-muted">{t('Thử từ khoá khác, hoặc bỏ dấu cũng được nhé.')}</p>
          </div>
        )}
      </Section>
    </div>
  )
}
