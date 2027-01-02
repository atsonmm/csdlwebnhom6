import { useCallback, useState } from 'react'
import { Mail } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useToast } from '@/components/common/Toast'
import EventFormDialog from '@/components/event/EventFormDialog'
import { useAuth } from '@/context/AuthProvider'
import { api } from '@/services/api'
import { usableTickets } from '@/utils/ticketImage'

function ResendDialog({ order, targets, onClose }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [to, setTo] = useState(targets[0].to)

  const send = async () => {
    const { email } = await api(`/orders/${encodeURIComponent(order.id)}/email`, { method: 'POST', body: { to } })
    toast(t('Đã gửi vé tới {{email}}. Chưa thấy thư thì xem cả mục thư rác.', { email }))
  }

  return (
    <EventFormDialog title={t('Gửi lại vé qua email')} event={order} ready submitLabel={t('Gửi vé')} onSubmit={send} onClose={onClose}>
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-sm font-bold">{t('Gửi tới')}</legend>
        {targets.map((x) => (
          <label key={x.to} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-sm border border-line px-3 py-2 text-sm has-checked:border-accent">
            <input type="radio" name="resend-to" checked={to === x.to} onChange={() => setTo(x.to)} className="size-4 shrink-0 accent-accent" />
            <span className="min-w-0">
              <b className="block break-all">{x.email}</b>
              <span className="text-xs text-muted">{x.label}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-muted">{t('Thư chỉ gồm các vé còn dùng được. Ai có mã vé đều vào cổng được, đừng chuyển tiếp cho người lạ.')}</p>
    </EventFormDialog>
  )
}

/** Nút "Gửi lại vé qua email": chỉ gửi tới email trên đơn hoặc email tài khoản. Không còn vé dùng được → không hiện */
export default function ResendTickets({ order, className }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const onOrder = order.buyer?.email
  const targets = [
    onOrder && { to: 'order', email: onOrder, label: t('Email trên đơn hàng') },
    user?.email && user.email.toLowerCase() !== onOrder?.toLowerCase() && { to: 'account', email: user.email, label: t('Email tài khoản') },
  ].filter(Boolean)
  if (!targets.length || !usableTickets(order).length) return null
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        <Mail aria-hidden className="size-4" /> {t('Gửi lại vé qua email')}
      </button>
      {open && <ResendDialog order={order} targets={targets} onClose={close} />}
    </>
  )
}
