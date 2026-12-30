import { ChevronLeft } from 'lucide-react'
import { useApiQuery } from '@/hooks/useOrgOrders'

function Fetched({ eventId }) {
  const { data, error } = useApiQuery(`/admin/events/${eventId}`, {})
  if (error) return <Title title={`Sự kiện #${eventId}`} />
  return data ? <Title title={data.event.title} orgName={data.organizer?.orgName} /> : <p className="text-sm text-muted">Đang tải…</p>
}

function Title({ title, orgName }) {
  return (
    <>
      <h2 className="font-display text-3xl leading-tight font-medium tracking-tight text-balance break-words">{title}</h2>
      <p className="mt-1 text-sm text-muted">{orgName ?? 'Sàn TicketNow'}</p>
    </>
  )
}

/** Đầu trang của một sự kiện (sổ đơn, tiền): đường về danh sách, tên sự kiện, lối sang trang kia.
 *  known: { title, orgName } có sẵn từ danh sách; thiếu (tải lại trang, khoảng ngày trống) thì hỏi máy chủ. */
export default function EventHead({ eventId, known, waiting, onBack, link }) {
  return (
    <header>
      <button type="button" onClick={onBack} className="-ml-1.5 inline-flex min-h-10 items-center gap-1 pr-2 text-sm font-semibold text-muted hover:text-ink">
        <ChevronLeft className="size-4" /> Tất cả sự kiện
      </button>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">{known ? <Title {...known} /> : waiting ? <p className="text-sm text-muted">Đang tải…</p> : <Fetched eventId={eventId} />}</div>
        {link && (
          <button type="button" onClick={link.onClick} className="min-h-10 text-sm font-semibold text-accent underline underline-offset-4 hover:text-ink">
            {link.label}
          </button>
        )}
      </div>
    </header>
  )
}
