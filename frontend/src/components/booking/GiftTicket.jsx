import { useCallback, useState } from 'react'
import { Gift } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useToast } from '@/components/common/Toast'
import EventFormDialog from '@/components/event/EventFormDialog'
import { useOrders } from '@/context/OrdersProvider'
import { api } from '@/services/api'
import { usableTickets } from '@/utils/ticketImage'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function GiftDialog({ order, ticket, onClose }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { reload } = useOrders()
  const [email, setEmail] = useState('')
  const [checked, setChecked] = useState(false)
  const to = email.trim()
  const valid = EMAIL.test(to)

  const give = async () => {
    await api(`/orders/${encodeURIComponent(order.id)}/tickets/${encodeURIComponent(ticket.code)}/gift`, { method: 'POST', body: { email: to } })
    toast(t('Đã tặng vé cho {{email}}', { email: to }))
    await reload()
  }

  return (
    <EventFormDialog title={t('Tặng vé')} event={order} ready={valid && checked} submitLabel={t('Tặng vé này')} onSubmit={give} onClose={onClose}>
      <p className="text-sm">
        {t('Vé')}: <b>{[ticket.name, ticket.seat].filter(Boolean).join(' · ')}</b>
      </p>
      <label className="block">
        <span className="mb-1.5 block text-sm font-bold">{t('Email tài khoản TicketNow của người nhận')}</span>
        <input
          autoFocus
          type="email"
          value={email}
          maxLength={254}
          onChange={(e) => {
            setEmail(e.target.value)
            setChecked(false) // đổi địa chỉ thì phải kiểm tra lại
          }}
          className="h-11 w-full rounded-sm border border-line bg-white px-3 text-base outline-none focus:border-accent md:text-sm"
        />
      </label>
      <p className="text-xs text-muted">{t('Người nhận có vé với mã mới trong mục Vé của tôi. Mã của bạn hết hiệu lực ngay. Vé được tặng không bán lại được; nếu sự kiện bị huỷ, tiền vẫn hoàn về cho người đã mua.')}</p>
      {valid && (
        <label className="flex cursor-pointer items-start gap-3 rounded-sm border border-line px-3 py-3 text-sm">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-accent" />
          <span className="min-w-0 break-words">{t('Tôi đã kiểm tra đúng email {{email}} và hiểu rằng không tự lấy lại vé được.', { email: to })}</span>
        </label>
      )}
    </EventFormDialog>
  )
}

/** Nút "Tặng vé" của MỘT vé: chỉ khi vé còn dùng được và suất chưa bắt đầu */
export default function GiftTicket({ order, ticket }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  if (!usableTickets(order).includes(ticket) || new Date(order.start) <= new Date()) return null
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
        <Gift aria-hidden className="size-4" /> {t('Tặng vé')}
      </button>
      {open && <GiftDialog order={order} ticket={ticket} onClose={close} />}
    </>
  )
}
