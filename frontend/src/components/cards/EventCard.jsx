import { Link } from 'react-router-dom'
import { eventPath, slugPath } from '@/utils/eventFormat'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import { useTranslation } from 'react-i18next'

/** Thẻ sự kiện ảnh dọc 3:4: ngày (xanh rêu), tên serif, địa điểm. `status` là nhãn trạng thái ("Sắp mở bán"…). */
export default function EventCard({ event }) {
  const { t } = useTranslation()
  const { status, date, time, title, venue } = event
  return (
    <Link
      to={event.slug ? slugPath(event.slug) : eventPath(event.title)}
      className="group block h-full transition-transform duration-200 hover:-translate-y-0.5"
    >
      <div className="overflow-hidden">
        <ImagePlaceholder ratio="3:4" label={t('ẢNH SỰ KIỆN')} src={event.poster} alt={title} className="transition-transform duration-500 group-hover:scale-[1.03]">
          {status && (
            <span className="absolute left-0 top-3 bg-accent px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-white">
              {status}
            </span>
          )}
        </ImagePlaceholder>
      </div>
      <p className="mt-3.5 text-[13px] font-semibold tracking-[0.02em] text-accent">
        {date} · {time}
      </p>
      <h3 className="mt-1.5 line-clamp-2 font-display text-xl font-medium leading-[1.15] tracking-tight transition-colors group-hover:text-accent">
        {title}
      </h3>
      <p className="mt-1.5 line-clamp-1 text-sm text-muted">{venue}</p>
    </Link>
  )
}