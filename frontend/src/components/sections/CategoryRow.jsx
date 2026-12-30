import { homeCards, useHome } from '@/hooks/useHome'
import { toCatalogCard } from '@/utils/cards'
import { eventListPath } from '@/utils/eventFilter'
import TicketCard from '@/components/cards/TicketCard'
import ScrollRow from '@/components/common/ScrollRow'
import Section from '@/components/common/Section'

/** Phần 3c · Hàng sự kiện theo danh mục: "Nhạc sống", "Sân khấu & Nghệ thuật" */
export default function CategoryRow({ id, title, category, limit = 4 }) {
  const { sections } = useHome()
  const events = homeCards(sections, 'catalog').map(toCatalogCard).filter((e) => e.category === category).slice(0, limit)
  return (
    <Section id={id} title={title} href={eventListPath({ category })}>
      <ScrollRow cols={4} className="pb-4">
        {events.map((e) => (
          <TicketCard key={e.id} event={e} />
        ))}
      </ScrollRow>
    </Section>
  )
}
