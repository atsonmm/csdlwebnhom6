import { useCallback, useState } from 'react'
import { Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import BankFields, { bankErrors, cleanHolder, digits } from '@/components/common/BankFields'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import EventFormDialog from '@/components/event/EventFormDialog'
import { REFUND_REASONS } from '@/constants/refunds'
import { useOrders } from '@/context/OrdersProvider'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'

const DETAIL_MIN = 10
const DETAIL_MAX = 1000
const pathOf = (order) => `/orders/${encodeURIComponent(order.id)}/refund-request`

function RefundDialog({ order, onClose }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { reload } = useOrders()
  const [reason, setReason] = useState('')
  const [detail, setDetail] = useState('')
  const [bank, setBank] = useState({ bankName: '', number: '', again: '', holder: '' })
  const errors = bankErrors(bank)
  const shown = Object.fromEntries(Object.entries(errors).filter(([k]) => bank[k])) // ô chưa nhập thì chưa báo lỗi

  const send = async () => {
    await api(pathOf(order), {
      method: 'POST',
      body: { reason, detail: detail.trim(), bankName: bank.bankName, accountNo: digits(bank.number), accountName: cleanHolder(bank.holder) },
    })
    toast(t('Đã gửi yêu cầu hoàn tiền'))
    await reload()
  }

  return (
    <EventFormDialog
      title={t('Yêu cầu hoàn tiền')}
      event={order}
      ready={Boolean(reason) && detail.trim().length >= DETAIL_MIN && !Object.keys(errors).length}
      submitLabel={t('Gửi yêu cầu')}
      onSubmit={send}
      onClose={onClose}
    >
      <p className="text-sm">
        {t('Hoàn cả đơn')}: <b className="tabular-nums">{formatVND(order.total)}</b>
      </p>
      <p className="rounded-sm border border-line px-3 py-2.5 text-sm">
        {t('TicketNow xét từng yêu cầu và không hoàn tiền vì lý do cá nhân như bận việc hoặc đặt nhầm.')}{' '}
        <Link to="/chinh-sach-doi-tra" target="_blank" className="font-semibold text-accent underline underline-offset-4">{t('Xem chính sách đổi trả')}</Link>
      </p>
      <fieldset>
        <legend className="mb-1.5 text-sm font-bold">{t('Lý do hoàn tiền')}</legend>
        {REFUND_REASONS.map((r) => (
          <label key={r.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm md:min-h-9">
            <input type="radio" name="refund-reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} className="size-4 accent-accent" />
            {t(r.label)}
          </label>
        ))}
      </fieldset>
      <label className="block">
        <span className="mb-1.5 block text-sm font-bold">{t('Mô tả cụ thể (ít nhất 10 ký tự)')}</span>
        <textarea
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          maxLength={DETAIL_MAX}
          className="h-20 w-full rounded-sm border border-line bg-white px-3 py-2 text-base outline-none focus:border-accent md:text-sm"
        />
      </label>
      <BankFields value={bank} errors={shown} onChange={(x) => setBank((v) => ({ ...v, ...x }))} />
      <p className="text-xs text-muted">{t('Trong lúc chờ duyệt, vé của đơn tạm khoá: không vào cổng, tặng hay bán lại được. Bạn có thể rút yêu cầu để dùng vé lại.')}</p>
    </EventFormDialog>
  )
}

/** Yêu cầu đang chờ: số tiền, tài khoản nhận và nút rút lại */
function Waiting({ order }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { reload } = useOrders()
  const [busy, setBusy] = useState(false)
  const r = order.refundRequest
  const undo = async () => {
    setBusy(true)
    try {
      await api(pathOf(order), { method: 'DELETE' })
      toast(t('Đã rút yêu cầu. Vé của bạn dùng lại bình thường.'))
    } catch (err) {
      toast(err.message)
    }
    await reload() // kể cả khi lỗi: có thể TicketNow vừa duyệt xong
    setBusy(false)
  }
  return (
    <>
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-semibold">{t('Yêu cầu hoàn tiền đang chờ duyệt')}</p>
        <p className="mt-1 text-sm text-muted">{t('{{amount}} về {{bank}} •••• {{last4}}. Vé của đơn tạm khoá trong lúc chờ.', { amount: formatVND(r.amount), bank: r.bankName, last4: r.last4 })}</p>
      </div>
      <Button variant="light" disabled={busy} onClick={undo}>{busy ? t('Đang gửi…') : t('Rút yêu cầu')}</Button>
    </>
  )
}

/** Khối hoàn tiền ở trang chi tiết đơn: gửi yêu cầu, theo dõi, hoặc biết vì sao bị từ chối. Đơn không áp dụng thì không hiện */
export default function RefundOrder({ order }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const r = order.refundRequest
  const box = (children) => <section aria-label={t('Hoàn tiền')} className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-sm border border-line bg-surface p-5">{children}</section>

  if (order.status === 'refunded' && r?.status === 'paid')
    return box(<p className="text-sm font-semibold">{t('Đã hoàn {{amount}} về {{bank}} •••• {{last4}}', { amount: formatVND(r.amount), bank: r.bankName, last4: r.last4 })}</p>)
  if (order.status !== 'paid') return null
  if (r?.status === 'pending') return box(<Waiting order={order} />)

  const rejected = r?.status === 'rejected'
  const bought = order.kind !== 'resale' && order.kind !== 'gift' && order.total > 0
  const canAsk = bought && new Date(order.start) > new Date()
  const intact = order.tickets.every((k) => !k.checkedInAt && !k.transferredAt && k.resale?.status !== 'listed')
  if (!canAsk && !rejected) return null
  return box(
    <>
      <div className="min-w-0 flex-1 basis-64">
        <p className={rejected ? 'font-semibold text-danger' : 'font-semibold'}>{rejected ? t('Yêu cầu hoàn tiền bị từ chối') : t('Cần hoàn tiền đơn này?')}</p>
        <p className="mt-1 break-words text-sm text-muted">
          {rejected
            ? `${t('Lý do:')} ${r.note}`
            : intact
              ? t('Khi sự kiện đổi ngày, đổi địa điểm hoặc thanh toán bị lỗi, bạn gửi yêu cầu để TicketNow xét duyệt.')
              : t('Đơn có vé đã dùng, đã tặng, đã bán lại hoặc đang đăng bán nên không gửi yêu cầu được.')}
        </p>
      </div>
      {canAsk && intact && (
        <Button variant="light" onClick={() => setOpen(true)}>
          <Undo2 aria-hidden className="size-4" /> {t('Yêu cầu hoàn tiền')}
        </Button>
      )}
      {open && <RefundDialog order={order} onClose={close} />}
    </>,
  )
}
