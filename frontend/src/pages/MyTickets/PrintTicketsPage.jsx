import { Printer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import QrCode from '@/components/booking/QrCode'
import Button from '@/components/common/Button'
import { savableTickets, ticketRows } from '@/utils/ticketImage'
import OrderGate from './OrderGate'

/** Một vé trên giấy: nằm trọn một trang, vé sau sang trang mới */
function PaperTicket({ order, ticket, index, total }) {
  const { t } = useTranslation()
  return (
    <section className="mb-6 break-inside-avoid rounded-sm border border-line bg-white p-6 text-ink not-last:break-after-page last:mb-0 sm:p-8 print:mb-0">
      <div className="flex items-center justify-between gap-3 text-sm font-semibold text-muted">
        <span>TicketNow</span>
        <span>{t('VÉ')} {index + 1}/{total}</span>
      </div>
      <h2 className="mt-3 font-display text-3xl font-medium leading-tight">{order.title}</h2>
      <dl className="mt-5 space-y-3 text-sm">
        {ticketRows(order, ticket, t).map(([label, value]) => (
          <div key={label} className="grid grid-cols-[100px_minmax(0,1fr)] gap-3">
            <dt className="text-muted">{label}</dt>
            <dd className="break-words font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 flex flex-col items-center border-t border-dashed border-line pt-6 text-center">
        <QrCode value={ticket.code} size={280} className="max-w-full" />
        <p className="mt-3 text-3xl font-semibold uppercase tracking-[0.12em] tabular-nums">{ticket.code}</p>
        <p className="mt-3 text-sm text-muted">{t('Mã chỉ vào cổng được một lần. Không chia sẻ cho người khác.')}</p>
      </div>
    </section>
  )
}

/** Trang /ve-cua-toi/:orderId/in-ve — xem trước rồi in vé (hoặc lưu PDF trong hộp thoại in) */
export default function PrintTicketsPage() {
  const { t } = useTranslation()
  const { orderId } = useParams()
  return (
    <OrderGate
      title={t('In vé {{id}}', { id: orderId })}
      action={(order) => savableTickets(order).length > 0 && (
        <Button variant="accent" onClick={() => window.print()}><Printer aria-hidden className="size-4" /> {t('In vé / Lưu PDF')}</Button>
      )}
    >
      {(order) => {
        const tickets = savableTickets(order)
        if (!tickets.length) return <p className="rounded-sm border border-dashed border-line p-10 text-center font-semibold">{t('Đơn này không có vé nào in được.')}</p>
        return (
          <>
            <p className="mb-4 text-sm text-muted">{t('Mỗi vé in trên một trang. Muốn có file PDF, chọn “Lưu dưới dạng PDF” ở mục máy in.')}</p>
            <div data-print-area>
              {tickets.map((k, i) => <PaperTicket key={k.code} order={order} ticket={k} index={i} total={tickets.length} />)}
            </div>
          </>
        )
      }}
    </OrderGate>
  )
}
