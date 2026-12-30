import { homeCards, useHome } from '@/hooks/useHome'
import { toTrendingCard } from '@/utils/cards'
import LoadError from '@/components/common/LoadError'
import TrendingCard from '@/components/cards/TrendingCard'
import { skeletonCards } from '@/components/common/Skeleton'
import ArrowRow from '@/components/common/ArrowRow'
import Section from '@/components/common/Section'
import { useTranslation } from 'react-i18next'

/** Phần 3b · Đang thịnh hành: 10 sự kiện nóng nhất, máy chủ xếp hạng theo vé bán gần đây và lượt lưu */
export default function TrendingEvents() {
  const { t: tr } = useTranslation()
  const { sections, loading, error } = useHome()
  // Hạng đếm theo thứ tự đang hiện, để luôn bắt đầu từ 1 dù có sự kiện vừa bị ẩn
  const trendingEvents = homeCards(sections, 'trending').map((c, i) => ({ ...toTrendingCard(c), rank: i + 1 }))
  if (!loading && !error && trendingEvents.length === 0) return null // không còn sự kiện nào sắp diễn
  // Máy tính: vừa đúng 4 thẻ một khung như các hàng khác (trừ 3 khoảng cách 1.25rem)
  const slot = 'w-[78%] shrink-0 snap-start sm:w-[46%] md:w-[38%] lg:w-[calc((100%-3.75rem)/4)]'
  return (
    <Section id="dang-thinh-hanh" title={tr('Đang thịnh hành')}>
      <LoadError message={error} />
      <ArrowRow className="pb-5">
        {loading && skeletonCards('trending').map((card) => <div key={card.key} className={slot}>{card}</div>)}
        {trendingEvents.map((t) => (
          <div key={t.id} className={slot}>
            <TrendingCard item={t} />
          </div>
        ))}
      </ArrowRow>
    </Section>
  )
}
