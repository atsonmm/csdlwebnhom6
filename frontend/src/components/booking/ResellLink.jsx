import { Repeat } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { RESALE_CUTOFF_HOURS } from '@/constants/rules'
import { usableTickets } from '@/utils/ticketImage'

/** Nút "Bán lại vé này": mở trang bán lại với đúng vé đã tích sẵn. Cùng điều kiện với máy chủ (services/resale.py) */
export default function ResellLink({ order, ticket }) {
  const { t } = useTranslation()
  const late = new Date(order.start) - Date.now() < RESALE_CUTOFF_HOURS * 3600000
  if (order.kind === 'gift' || late || !usableTickets(order).includes(ticket)) return null
  return (
    // mã vé đi bằng state, không nằm trên địa chỉ trang: ai có mã là vào cổng được
    <Link to="/ban-lai-ve" state={{ ticket: ticket.code }} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
      <Repeat aria-hidden className="size-4" /> {t('Bán lại vé này')}
    </Link>
  )
}
