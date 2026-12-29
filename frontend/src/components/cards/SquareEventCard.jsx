import { Link } from 'react-router-dom'
import { eventPath, slugPath } from '@/utils/eventFormat'
import { formatK } from '@/utils/format'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import EventBadge from './EventBadge'
import { useTranslation } from 'react-i18next'

/** Thẻ ảnh vuông 1:1 — dùng trong lọc theo thành phố */
export default function SquareEventCard({ event }) {
  const { t } = useTranslation()
  return (
    <Link
      to={event.slug ? slugPath(event.slug) : eventPath(event.title)}
      className="group block h-full transition-transform duration-200 hover:-translate-y-0.5"
    >
      <div className="overflow-hidden">
        <ImagePlaceholder ratio="1:1" label={t('ẢNH')} src={event.poster} alt={event.title} className="transition-transform duration-500 group-hover:scale-[1.03]">
          <span className="absolute left-0 top-2.5 bg-surface px-2 py-0.5 text-xs font-semibold">{event.date}</span>
          {event.state && event.state !== 'on-sale' && <EventBadge state={event.state} size="sm" className="absolute bottom-2.5 left-2.5" />}
        </ImagePlaceholder>
      </div>
      <h3 className="mt-3 line-clamp-2 min-h-[2.4em] font-display text-lg font-medium leading-tight tracking-tight transition-colors group-hover:text-accent">
        {event.title}
      </h3>
      <div className="mt-1.5 flex items-center justify-between text-sm">
        <span className="text-muted">{event.city}</span>
        <span>
          {t('Từ')} <b className="font-semibold">{formatK(event.price)}</b>
        </span>
      </div>
    </Link>
  )
}