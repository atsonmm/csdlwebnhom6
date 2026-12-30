import { Navigation } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import Button from '@/components/common/Button'
import { directionsUrl, mapEmbedUrl, mapQuery } from '@/utils/maps'
import { Panel } from './EventSections'

/** Khu "Địa điểm": tên, địa chỉ, bản đồ và nút chỉ đường. Sự kiện online không có khu này */
export default function EventLocation({ event }) {
  const { t, i18n } = useTranslation()
  const query = mapQuery(event)
  if (!query) return null
  return (
    <Panel id="dia-diem" title={t('Địa điểm')}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <p className="font-semibold">{event.venue}</p>
          <p className="text-sm text-muted">{event.address}</p>
        </div>
        <Button as="a" href={directionsUrl(query)} target="_blank" rel="noopener noreferrer" variant="outline">
          <Navigation className="size-4" aria-hidden /> {t('Chỉ đường')}
        </Button>
      </div>
      <iframe
        title={t('Bản đồ {{venue}}', { venue: event.venue })}
        src={mapEmbedUrl(query, i18n.language)}
        loading="lazy" // chỉ tải khi cuộn gần tới
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
        className="block h-72 w-full border-t border-line bg-bg md:h-80"
      />
    </Panel>
  )
}
