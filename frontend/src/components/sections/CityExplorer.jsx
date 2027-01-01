import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'
import { cities, inCity } from '@/constants/discover'
import { useEvents } from '@/hooks/useEvent'
import { homeCards, useHome } from '@/hooks/useHome'
import { fullRows, toCatalogCard, toTicketCard } from '@/utils/cards'
import { cn } from '@/utils/utils'
import SquareEventCard from '@/components/cards/SquareEventCard'
import { Bone, skeletonCards } from '@/components/common/Skeleton'
import EmptyNote from '@/components/common/EmptyNote'
import Container from '@/components/common/Container'
import { SectionHeading } from '@/components/common/Section'

/** Phần 8 · "Theo thành phố": 3 ô chữ lớn (đồng thời là tab lọc), lưới sự kiện vuông cập nhật theo thành phố. */
export default function CityExplorer() {
  const { t } = useTranslation()
  const [cityId, setCityId] = useState('hcm')
  const { sections, loading: homeLoading, error } = useHome()
  const city = cities.find((c) => c.id === cityId)
  // Số sự kiện thật của từng thành phố (đếm trên toàn bộ kho sự kiện đang bán)
  const { events: all, loading: counting, error: countError } = useEvents({ limit: 200 })
  const inPlace = (id) => all.filter((e) => inCity(id, e.city))
  const countOf = (id) => inPlace(id).length
  // Sự kiện được chọn cho trang chủ đứng trước, thiếu thì lấy thêm trong kho; suất đã diễn chỉ dùng khi không còn gì khác
  const picked = homeCards(sections, 'catalog').filter((e) => inCity(cityId, e.city))
  const pool = [...picked.map((e) => [e, toCatalogCard(e)]), ...inPlace(cityId).filter((e) => !picked.some((p) => p.slug === e.slug)).map((e) => [e, toTicketCard(e)])]
  const upcoming = pool.filter(([e]) => e.saleState !== 'ended')
  const events = fullRows(upcoming.length ? upcoming : pool, 5, 10).map(([, card]) => card)
  const loading = homeLoading || (counting && !picked.length)
  if (error) return null // banner đầu trang đã báo lỗi

  return (
    <section id="thanh-pho" className="py-10 md:py-16">
      <Container>
        <SectionHeading title="Theo thành phố" />
        <div role="tablist" aria-label={t('Lọc theo thành phố')} className="grid grid-cols-2 border-t-2 border-ink md:grid-cols-3">
          {cities.map((c, i) => {
            const active = c.id === cityId
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCityId(c.id)}
                className={cn(
                  'flex min-h-[120px] flex-col justify-between border-b border-line p-4 text-left transition-colors hover:bg-surface md:min-h-[180px] md:p-6',
                  i === 1 && 'border-l md:border-l-0',
                  i === 2 && 'col-span-2 md:col-span-1', // điện thoại: ô thứ ba chiếm cả hàng dưới
                  i > 0 && 'md:border-l',
                  active && 'bg-surface',
                )}
              >
                <span className="font-display text-2xl font-medium leading-tight tracking-tight md:text-4xl">{t(c.name)}</span>
                <span className={cn('text-xs font-semibold tracking-[0.1em]', active ? 'text-accent' : 'text-muted')}>
                  {!countError && <>{counting ? '…' : countOf(c.id)} {t('SỰ KIỆN')}</>}
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-6 flex items-baseline justify-between gap-4">
          {counting ? (
            <Bone className="h-4 w-56" />
          ) : !countError && (
            <p className="text-sm text-muted">
              <Trans
                i18nKey="<b>{{count}}</b> sự kiện tại <b>{{city}}</b> — gợi ý nổi bật:"
                values={{ count: countOf(city.id), city: t(city.name) }}
                components={{ b: <b className="text-ink" /> }}
              />
            </p>
          )}
          <Link to={`/thanh-pho/${cityId}`} className="ml-auto inline-flex min-h-11 shrink-0 items-center text-xs font-semibold underline decoration-ink underline-offset-4 hover:text-accent hover:decoration-accent md:min-h-0 md:text-sm">
            {t('Hiện tất cả →')}
          </Link>
        </div>

        {!loading && !countError && events.length === 0 && <EmptyNote className="mt-6">{t('Chưa có sự kiện nào ở thành phố này.')}</EmptyNote>}
        <div key={cityId} role="tabpanel" className="mt-6 grid animate-pop grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-5 lg:gap-6">
          {loading ? skeletonCards('square', 5) : events.map((e, i) => (
            // Máy tính bảng 3 cột: ẩn các thẻ lẻ ở hàng cuối
            <div key={e.id} className={cn(events.length > 3 && i >= events.length - (events.length % 3) && 'md:max-lg:hidden')}>
              <SquareEventCard event={e} />
            </div>
          ))}
        </div>
      </Container>
    </section>
  )
}