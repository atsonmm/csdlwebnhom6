import { Link } from 'react-router-dom'
import { eventPath, slugPath } from '@/utils/eventFormat'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import EventBadge from './EventBadge'
import { useTranslation } from 'react-i18next'

/** Thẻ xếp hạng "Đang thịnh hành": ảnh 16:9, số hạng serif lớn ở góc dưới trái */
export default function TrendingCard({ item }) {
  const { t } = useTranslation()
  return (
    <Link to={item.slug ? slugPath(item.slug) : eventPath(item.title)} className="group block transition-transform duration-200 hover:-translate-y-0.5">
      <div className="overflow-hidden">
        <ImagePlaceholder ratio="16:9" tone="dark" label={t('ẢNH')} src={item.wide} alt={item.title} className="transition-transform duration-500 group-hover:scale-[1.03]">
          <span aria-hidden className="absolute bottom-1 left-3 font-display text-7xl font-medium leading-none text-white drop-shadow-[0_2px_8px_rgb(0_0_0/0.45)]">
            {item.rank}
          </span>
          {item.state && item.state !== 'on-sale' && <EventBadge state={item.state} size="sm" className="absolute bottom-2.5 right-2.5" />}
        </ImagePlaceholder>
      </div>
      <p className="mt-3 text-[13px] font-semibold text-accent">
        {t('HẠNG')} {item.rank} · {item.date}
      </p>
      <h3 className="mt-1 line-clamp-2 font-display text-lg font-medium leading-tight tracking-tight">{item.title}</h3>
    </Link>
  )
}