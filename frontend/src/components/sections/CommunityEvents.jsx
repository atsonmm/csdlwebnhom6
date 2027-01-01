import { Link } from 'react-router-dom'
import { useCommunityEvents } from '@/hooks/useEvent'
import { fullRows, toTicketCard } from '@/utils/cards'
import TicketCard from '@/components/cards/TicketCard'
import ScrollRow from '@/components/common/ScrollRow'
import Section from '@/components/common/Section'
import { useTranslation } from 'react-i18next'

/** Sự kiện do Ban tổ chức đăng và đã được sàn duyệt (lấy từ máy chủ) */
export default function CommunityEvents() {
  const { t } = useTranslation()
  // Suất đã diễn không còn là "mới": bỏ khỏi hàng này (trang sự kiện vẫn mở được)
  const events = fullRows(useCommunityEvents().filter((e) => e.saleState !== 'ended'), 4, 8)
  if (!events.length) return null
  return (
    <Section
      id="moi-len-san"
      title={t('Mới lên sàn')}
      action={
        <Link to="/ban-to-chuc" className="inline-flex min-h-11 shrink-0 items-center text-xs font-semibold underline decoration-ink underline-offset-4 hover:text-accent hover:decoration-accent md:min-h-0 md:text-sm">
          {t('Bạn cũng muốn bán vé? →')}
        </Link>
      }
    >
      <ScrollRow cols={4} className="pb-4">
        {events.map((e) => (
          <TicketCard key={e.slug} event={toTicketCard(e)} />
        ))}
      </ScrollRow>
    </Section>
  )
}
