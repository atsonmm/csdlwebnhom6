import { homeCards, useHome } from '@/hooks/useHome'
import { toTrendingCard } from '@/utils/cards'
import LoadError from '@/components/common/LoadError'
import TrendingCard from '@/components/cards/TrendingCard'
import ScrollRow from '@/components/common/ScrollRow'
import Section from '@/components/common/Section'
import { useTranslation } from 'react-i18next'

/** Phần 3b · Đang thịnh hành */
export default function TrendingEvents() {
  const { t: tr } = useTranslation()
  const { sections, error } = useHome()
  // Hạng đếm theo thứ tự đang hiện, để luôn bắt đầu từ 1 dù có sự kiện vừa bị ẩn
  const trendingEvents = homeCards(sections, 'trending').map((c, i) => ({ ...toTrendingCard(c), rank: i + 1 }))
  return (
    <Section id="dang-thinh-hanh" title={tr('Đang thịnh hành')}>
      <LoadError message={error} />
      <ScrollRow cols={4} className="pb-5">
        {trendingEvents.map((t) => (
          <TrendingCard key={t.id} item={t} />
        ))}
      </ScrollRow>
    </Section>
  )
}
