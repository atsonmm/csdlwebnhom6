import { Fragment, useState } from 'react'
import BlogSection from '@/components/sections/BlogSection'
import CategoryRow from '@/components/sections/CategoryRow'
import CityExplorer from '@/components/sections/CityExplorer'
import CommunityEvents from '@/components/sections/CommunityEvents'
import FeaturedEvents from '@/components/sections/FeaturedEvents'
import HeroBanner from '@/components/sections/HeroBanner'
import MoreCategoryRows from '@/components/sections/MoreCategoryRows'
import TrendingEvents from '@/components/sections/TrendingEvents'
import WeekendSchedule from '@/components/sections/WeekendSchedule'
import { useTranslation } from 'react-i18next'

/** Trang chủ "/" */
export default function HomePage() {
  const { t } = useTranslation()
  const [tries, setTries] = useState(0) // bấm "Thử lại": dựng lại mọi khu để cùng tải lại dữ liệu
  return (
    <Fragment key={tries}>
      <h1 className="sr-only">{t('TicketNow: mua vé concert, sân khấu và sự kiện')}</h1>
      <HeroBanner onRetry={() => setTries((n) => n + 1)} />
      <FeaturedEvents />
      <CommunityEvents />
      <TrendingEvents />
      <CategoryRow id="nhac-song" title={t('Nhạc sống')} category="nhac-song" />
      <CategoryRow id="san-khau" title={t('Sân khấu & Nghệ thuật')} category="san-khau" />
      <MoreCategoryRows />
      <WeekendSchedule />
      <CityExplorer />
      <BlogSection />
    </Fragment>
  )
}