import { useEffect, useRef } from 'react'
import { Clock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useCountdown } from '@/hooks/useCountdown'

const pad = (n) => String(n).padStart(2, '0')
const GRACE = 1500 // giờ trong API cắt tới giây: hỏi máy chủ muộn hơn một chút để chắc chắn đã hết hạn

/** Đồng hồ 5 phút chọn vé. deadline: xem useEventQueue. Hết giờ gọi onDone đúng một lần cho mỗi hạn (pickUntil). */
export default function PickTimer({ pickUntil, deadline, onDone }) {
  const { t } = useTranslation()
  const left = useCountdown(deadline)
  const cb = useRef(onDone)
  cb.current = onDone
  const fired = useRef(null)

  useEffect(() => {
    if (!left.done || fired.current === pickUntil) return undefined
    const timer = setTimeout(() => {
      fired.current = pickUntil
      cb.current?.()
    }, GRACE)
    return () => clearTimeout(timer)
  }, [left.done, pickUntil])

  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums">
      <Clock aria-hidden className="size-4" />
      <span role="timer" aria-label={t('Thời gian chọn vé còn lại')}>{pad(left.minutes)}:{pad(left.seconds)}</span>
    </span>
  )
}
