import { useCallback, useEffect, useState } from 'react'
import { Clock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { usePendingHolds } from '@/context/PendingHoldsProvider'
import { useHoldCountdown } from '@/hooks/useHoldCountdown'
import { cancelHold } from '@/services/checkout'
import { formatShow } from '@/utils/eventFormat'
import { formatVND } from '@/utils/format'
import LeaveOrderDialog from './LeaveOrderDialog'

const pad = (n) => String(n).padStart(2, '0')

/** Một đơn đang giữ chỗ: đếm ngược theo giờ máy chủ; hết giờ thì gọi onExpire */
function PendingOrder({ hold, onExpire, onCancel }) {
  const { t } = useTranslation()
  const left = useHoldCountdown(hold.expiresAt, hold.serverNow)
  useEffect(() => {
    if (left.done) onExpire()
  }, [left.done, onExpire])

  if (left.done) return null
  return (
    <li className="p-5 sm:flex sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-danger">
          <Clock aria-hidden className="size-4" /> {t('Giữ vé còn')}{' '}
          <span role="timer" aria-label={t('Thời gian còn lại')} className="tabular-nums">{pad(Math.floor(left.diff / 60000))}:{pad(left.seconds)}</span>
        </p>
        <h3 className="mt-1 font-display text-2xl font-medium leading-tight">{hold.title}</h3>
        <p className="mt-1 text-sm text-muted">{formatShow({ ...hold, start: new Date(hold.start) })}</p>
        <p className="mt-1 text-sm">
          {hold.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}
          {hold.seats.length > 0 && <> · {t('Ghế:')} {hold.seats.map((s) => s.label).join(', ')}</>}
        </p>
        <p className="mt-1 text-sm">{t('Tổng tiền')} <b className="tabular-nums">{formatVND(hold.total)}</b></p>
      </div>
      <div className="mt-4 flex shrink-0 flex-col gap-2 sm:mt-0 sm:w-44">
        {/* Chưa điền người nhận vé thì về bước điền thông tin trước */}
        <Button as={Link} to={`/dat-ve/${hold.id}/${hold.buyer ? 'thanh-toan' : 'cau-hoi'}`} variant="accent">{t('Thanh toán tiếp')}</Button>
        <Button variant="light" onClick={() => onCancel(hold)}>{t('Huỷ đơn')}</Button>
      </div>
    </li>
  )
}

/** Khối "Chờ thanh toán" đầu trang Vé của tôi; không có đơn nào thì không hiện gì. onExpire: tải lại vé (đơn có thể vừa được trả) */
export default function PendingOrders({ onExpire }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { holds, reload: load } = usePendingHolds()
  const [leaving, setLeaving] = useState(null) // đơn đang hỏi huỷ
  const [busy, setBusy] = useState(false)

  const expired = useCallback(() => {
    load()
    onExpire?.()
  }, [load, onExpire])

  const cancel = async () => {
    setBusy(true)
    try {
      await cancelHold(leaving.id)
      toast(t('Đã huỷ đơn'))
    } catch (err) {
      // 404: đơn đã hết hạn hoặc vừa được thanh toán → tải lại để thấy đúng
      if (err.status !== 404) toast(t('Chưa huỷ được đơn, vui lòng thử lại'))
    }
    setBusy(false)
    setLeaving(null)
    expired()
  }

  if (!holds.length) return null
  return (
    <section aria-labelledby="pending-orders-title" className="mb-7 rounded-sm border border-accent bg-surface">
      <h2 id="pending-orders-title" className="border-b border-line px-5 py-3 font-display text-xl font-medium">{t('Chờ thanh toán')}</h2>
      <ul className="divide-y divide-line">
        {holds.map((h) => <PendingOrder key={h.id} hold={h} onExpire={expired} onCancel={setLeaving} />)}
      </ul>
      <LeaveOrderDialog open={Boolean(leaving)} busy={busy} stayLabel={t('Giữ lại đơn')} onStay={() => setLeaving(null)} onLeave={cancel} />
    </section>
  )
}
