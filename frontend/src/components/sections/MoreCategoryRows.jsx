import { useTranslation } from 'react-i18next'
import { categories } from '@/constants/navigation'
import { useEvents } from '@/hooks/useEvent'
import { toTicketCard } from '@/utils/cards'
import { eventListPath, sortEvents } from '@/utils/eventFilter'
import TicketCard from '@/components/cards/TicketCard'
import ScrollRow from '@/components/common/ScrollRow'
import Section from '@/components/common/Section'

/** Hai danh mục này đã có hàng riêng lấy từ dữ liệu trang chủ (CategoryRow) */
const HAS_ROW = ['nhac-song', 'san-khau']
const MAX = 4

/** Các danh mục còn lại: mỗi danh mục một hàng, sự kiện chưa diễn đứng trước; danh mục chưa có sự kiện thì ẩn */
export default function MoreCategoryRows() {
  const { t } = useTranslation()
  const { events } = useEvents({ limit: 200 })
  const sorted = sortEvents(events)
  return categories
    .filter((c) => !HAS_ROW.includes(c.id))
    .map((c) => ({ ...c, events: sorted.filter((e) => e.category === c.id).slice(0, MAX) }))
    .filter((c) => c.events.length > 0)
    .map((c) => (
      <Section key={c.id} id={c.id} title={t(c.label)} href={eventListPath({ category: c.id })}>
        <ScrollRow cols={4} className="pb-4">
          {c.events.map((e) => (
            <TicketCard key={e.slug} event={toTicketCard(e)} />
          ))}
        </ScrollRow>
      </Section>
    ))
}
