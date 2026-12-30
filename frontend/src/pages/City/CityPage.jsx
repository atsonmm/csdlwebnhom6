import { ChevronRight } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { cities, inCity } from '@/constants/discover'
import { useEvents } from '@/hooks/useEvent'
import { toTicketCard } from '@/utils/cards'
import { cn } from '@/utils/utils'
import TicketCard from '@/components/cards/TicketCard'
import LoadError from '@/components/common/LoadError'
import Container from '@/components/common/Container'
import { skeletonCards } from '@/components/common/Skeleton'
import NotFoundPage from '../NotFound/NotFoundPage'
import { usePageTitle } from '@/hooks/usePageTitle'

/** Toàn bộ sự kiện trong một thành phố: /thanh-pho/:cityId (từ nút "Hiện tất cả" ở mục Theo thành phố) */
export default function CityPage() {
  const { t } = useTranslation()
  const { cityId } = useParams()
  const city = cities.find((c) => c.id === cityId)
  const { events, loading, error, reload } = useEvents({ limit: 200, sort: 'start' })
  usePageTitle(city && t(city.name))
  if (!city) return <NotFoundPage />
  const list = events.filter((e) => inCity(cityId, e.city))

  return (
    <Container className="py-6 md:py-10">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-muted">
        <Link to="/" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">{t('Trang chủ')}</Link>
        <ChevronRight className="size-3.5" />
        <Link to="/#thanh-pho" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">{t('Theo thành phố')}</Link>
        <ChevronRight className="size-3.5" />
        <span className="font-semibold text-ink">{t(city.name)}</span>
      </nav>

      <h1 className="font-display text-4xl font-medium tracking-tight md:text-5xl">{t(city.name)}</h1>
      <p className="mt-2 text-sm text-muted">
        {loading ? t('Đang tải…') : !error && t('Tìm thấy {{count}} sự kiện', { count: list.length })}
      </p>

      <div role="tablist" aria-label={t('Chọn thành phố')} className="mt-6 flex flex-wrap gap-2">
        {cities.map((c) => (
          <Link
            key={c.id}
            to={`/thanh-pho/${c.id}`}
            role="tab"
            aria-selected={c.id === cityId}
            className={cn('rounded-sm border px-3 py-2 text-sm font-semibold', c.id === cityId ? 'border-ink bg-ink text-bg' : 'border-line hover:border-ink')}
          >
            {t(c.name)}
          </Link>
        ))}
      </div>

      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-5 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">{skeletonCards('ticket', 8)}</div>
      ) : error ? (
        <LoadError onRetry={reload} className="mt-8" />
      ) : list.length ? (
        <div className="mt-8 grid animate-pop grid-cols-1 gap-5 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {list.map((e) => (
            <TicketCard key={e.slug} event={toTicketCard(e)} />
          ))}
        </div>
      ) : (
        <div className="mt-8 border border-dashed border-line bg-surface p-8 text-center text-sm text-muted">{t('Chưa có sự kiện nào ở thành phố này.')}</div>
      )}
    </Container>
  )
}
