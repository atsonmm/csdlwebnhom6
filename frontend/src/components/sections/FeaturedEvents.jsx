import { useState } from 'react'
import { Link } from 'react-router-dom'
import { homeCards, useHome } from '@/hooks/useHome'
import { fullRows, toEventCard } from '@/utils/cards'
import { eventListPath } from '@/utils/eventFilter'
import Button from '@/components/common/Button'
import EmptyNote from '@/components/common/EmptyNote'
import EventCard from '@/components/cards/EventCard'
import { skeletonCards } from '@/components/common/Skeleton'
import ScrollRow from '@/components/common/ScrollRow'
import Section from '@/components/common/Section'
import Tabs from '@/components/common/Tabs'
import { useTranslation } from 'react-i18next'

const TABS = [
  { id: 'upcoming', label: 'Sắp mở bán' },
  { id: 'new', label: 'Mới mở bán' },
]

/** Phần 3a · Tabs Sắp mở bán / Mới mở bán */
export default function FeaturedEvents() {
  const { t } = useTranslation()
  const [tab, setTab] = useState('upcoming')
  const { sections, loading, error } = useHome()
  const key = tab === 'upcoming' ? 'featured-upcoming' : 'featured-new'
  const cards = fullRows(homeCards(sections, key), 4).map((c) => toEventCard(c, key))

  if (error) return null // banner đầu trang đã báo lỗi

  return (
    <Section id="su-kien" className="pt-6 md:pt-8">
      <Tabs items={TABS} value={tab} onChange={setTab} label={t('Lọc sự kiện')} className="mb-5" />
      <div key={tab} role="tabpanel" className="animate-pop">
        {!loading && cards.length === 0 && <EmptyNote>{t('Chưa có sự kiện nào trong mục này.')}</EmptyNote>}
        <ScrollRow cols={4}>
          {loading ? skeletonCards('poster') : cards.map((e) => (
            <EventCard key={e.id} event={e} />
          ))}
        </ScrollRow>
      </div>
      <div className="mt-6 text-center">
        <Button as={Link} to={eventListPath()} variant="outline">
          {t('Xem tất cả sự kiện →')}
        </Button>
      </div>
    </Section>
  )
}
