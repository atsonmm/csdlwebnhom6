import { Link, useNavigate } from 'react-router-dom'
import { eventPath, slugPath } from '@/utils/eventFormat'
import { formatK } from '@/utils/format'
import Button from '@/components/common/Button'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import { isUnavailable } from '@/utils/cards'
import EventBadge from './EventBadge'
import { useTranslation } from 'react-i18next'

/** Thẻ vé ảnh 16:10, tên serif, giá "Từ 850K" + nút "Lấy vé" */
export default function TicketCard({ event }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { title, city, date, price } = event
  const to = event.slug ? slugPath(event.slug) : eventPath(title)

  return (
    <article className="group relative flex h-full flex-col border border-line bg-surface transition-transform duration-200 hover:-translate-y-0.5">
      <Link to={to} tabIndex={-1} aria-hidden className="block overflow-hidden">
        <ImagePlaceholder ratio="16:10" label={t('ẢNH SỰ KIỆN')} src={event.wide} alt={title} className="transition-transform duration-500 group-hover:scale-[1.03]">
          {event.state && event.state !== 'on-sale' && <EventBadge state={event.state} size="sm" className="absolute bottom-2.5 left-2.5" />}
        </ImagePlaceholder>
      </Link>

      <div className="flex-1 px-4 pb-3 pt-3.5">
        <h3 className="line-clamp-2 font-display text-lg font-medium leading-tight tracking-tight">
          <Link to={to} className="transition-colors hover:text-accent">
            {title}
          </Link>
        </h3>
        <p className="mt-1 text-xs text-muted">
          {city} · {date}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-3">
        <p className="text-xs">
          {t('Từ')} <span className="text-base font-semibold">{formatK(price)}</span>
        </p>
        {isUnavailable(event.state) ? (
          <Button variant="light" size="xs" onClick={() => navigate(to)}>
            {t('Xem chi tiết')}
          </Button>
        ) : (
          <Button variant="accent" size="xs" onClick={() => navigate(`${to}#ve`)}>
            {t('Lấy vé')}
          </Button>
        )}
      </div>
    </article>
  )
}