import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useLockBodyScroll } from '@/hooks'
import { useWakeLock } from '@/hooks/useWakeLock'
import { formatEventDate } from '@/utils/eventFormat'
import QrCode from './QrCode'
import { useTranslation } from 'react-i18next'

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
/** Cỡ QR theo bề ngang màn hình: 86% chiều rộng, từ 240 đến 420 px */
const qrSize = () => clamp(Math.round((typeof window === 'undefined' ? 390 : window.innerWidth) * 0.86), 240, 420)

/**
 * Mã vé toàn màn hình để đưa cho nhân viên soát: nền trắng, QR to nhất có thể, mã vé chữ lớn.
 * Giữ màn hình sáng khi đang mở; Esc hoặc nút Đóng để thoát.
 */
export default function TicketQrSheet({ ticket, order, onClose }) {
  const { t } = useTranslation()
  const [size, setSize] = useState(qrSize)
  const close = useRef(null)
  useWakeLock(true)
  useLockBodyScroll(true)

  useEffect(() => {
    close.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    const onResize = () => setSize(qrSize())
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
    }
  }, [onClose])

  return (
    <div role="dialog" aria-modal="true" aria-label={t('Mã vé {{code}}', { code: ticket.code })} className="pb-safe pt-safe fixed inset-0 z-[70] flex flex-col items-center overflow-y-auto bg-white px-5 text-ink">
      <div className="flex w-full max-w-md items-start justify-between gap-3 pt-4">
        <div className="min-w-0">
          <p className="line-clamp-2 font-display text-xl font-medium leading-tight tracking-tight">{order.title}</p>
          <p className="mt-1 text-sm text-muted">
            {order.startTime}, {formatEventDate(new Date(order.start))} · {order.venue}
          </p>
        </div>
        <button ref={close} type="button" onClick={onClose} aria-label={t('Đóng')} className="grid size-12 shrink-0 place-items-center rounded-sm border border-line bg-surface">
          <X aria-hidden className="size-6" />
        </button>
      </div>

      <div className="my-auto flex flex-col items-center py-6">
        <QrCode value={ticket.code} size={size} className="max-w-full" />
        <p className="mt-5 text-3xl font-semibold uppercase tracking-[0.12em] tabular-nums">{ticket.code}</p>
        <p className="mt-2 text-lg font-semibold">
          {ticket.name}
          {ticket.seat && <span> · {ticket.seat}</span>}
        </p>
        <p className="mt-4 max-w-xs text-center text-sm text-muted">{t('Đưa mã này cho nhân viên soát vé. Tăng độ sáng màn hình nếu khó quét.')}</p>
      </div>
    </div>
  )
}