import { useEffect } from 'react'
import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react'
import { cn } from '@/utils/utils'

const pad = (n) => String(n).padStart(2, '0')
const hhmm = (iso) => {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const LOOK = {
  'checked-in': { bg: 'bg-ok', Icon: CheckCircle2, title: () => 'HỢP LỆ' },
  already: { bg: 'bg-[#a87400]', Icon: Clock, title: (t) => `ĐÃ SOÁT LÚC ${hhmm(t.checkedInAt)}` },
  error: { bg: 'bg-danger', Icon: XCircle, title: () => 'KHÔNG HỢP LỆ' },
}

/**
 * Kết quả một lần soát, phủ toàn chiều ngang phía trên camera, chữ rất lớn để nhìn một giây là biết.
 * Xanh (hợp lệ) tự tắt sau autoDismissMs để quét tiếp; vàng (đã soát) / đỏ (không hợp lệ) nằm lại tới khi chạm.
 */
export default function ResultSheet({ scan, onDismiss, autoDismissMs = 2500 }) {
  const look = LOOK[scan.kind]
  const t = scan.ticket || {}
  const success = scan.kind === 'checked-in'

  useEffect(() => {
    if (!success) return undefined
    const id = setTimeout(onDismiss, autoDismissMs)
    return () => clearTimeout(id)
  }, [success, onDismiss, autoDismissMs, scan.id])

  return (
    <div
      role={success ? 'status' : 'alert'}
      onClick={onDismiss}
      className={cn('absolute inset-x-0 top-0 z-30 cursor-pointer px-5 pb-5 pt-6 text-white shadow-lg', look.bg)}
    >
      <p className="flex items-center gap-3 font-display text-[40px] font-medium leading-none tracking-tight sm:text-5xl">
        <look.Icon aria-hidden className="size-10 shrink-0 sm:size-12" />
        {look.title(t)}
      </p>

      {scan.kind === 'error' ? (
        <p className="mt-4 text-xl font-semibold leading-snug">{scan.message}</p>
      ) : (
        <div className="mt-4 space-y-1">
          <p className="text-2xl font-semibold leading-tight">
            {t.tierName}
            {t.seat && <span> · {t.seat}</span>}
          </p>
          <p className="text-base">
            {t.buyerName} · đơn {t.orderId}
          </p>
          <p className="text-sm text-white/85">{t.eventTitle}</p>
        </div>
      )}
      <p className="mt-3 text-sm font-semibold tabular-nums tracking-[0.1em] text-white/90">{t.code}</p>

      {scan.showToday === false && (
        <p className="mt-3 flex items-center gap-2 rounded-sm bg-white px-3 py-2.5 text-base font-bold text-[#7a5500]">
          <AlertTriangle aria-hidden className="size-5 shrink-0" /> Vé không phải suất hôm nay
        </p>
      )}

      {!success && (
        <button type="button" onClick={onDismiss} className="mt-4 h-14 w-full rounded-sm border border-white/60 bg-white/15 text-lg font-semibold hover:bg-white/25">
          Quét tiếp
        </button>
      )}
    </div>
  )
}