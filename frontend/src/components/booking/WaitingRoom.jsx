import { useEffect, useRef } from 'react'
import { ArrowLeft, CalendarDays } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Button from '@/components/common/Button'
import { useCountdown } from '@/hooks/useCountdown'
import { useWakeLock } from '@/hooks/useWakeLock'
import { formatShow, slugPath } from '@/utils/eventFormat'

const TURN_MS = 3000 // "Đến lượt bạn rồi!" hiện chừng này rồi tự vào chọn vé
const pad = (n) => String(n).padStart(2, '0')

function TicketMark({ left }) {
  return (
    <svg aria-hidden viewBox="0 0 66 38" style={{ left: `${left}%` }}
      className="absolute bottom-4 h-[38px] w-[66px] -translate-x-1/2 transition-[left] duration-700 motion-reduce:transition-none">
      <path d="M3 1h60a2 2 0 0 1 2 2v10a6 6 0 0 0 0 12v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V25a6 6 0 0 0 0-12V3a2 2 0 0 1 2-2z" className="fill-accent" />
      <path d="M46 5v28" strokeDasharray="3 3" className="stroke-bg" />
      <text x="24" y="27" fontSize="23" textAnchor="middle" className="fill-bg font-display">N</text>
    </svg>
  )
}

function InLine({ queue, error, onLeave }) {
  const { t } = useTranslation()
  const { ahead, aheadAtJoin } = queue
  const done = aheadAtJoin > 0 ? Math.round(Math.min(1, Math.max(0, 1 - ahead / aheadAtJoin)) * 100) : 100
  return (
    <>
      <div className="relative mt-16">
        <div role="progressbar" aria-label={t('Tiến độ hàng chờ')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={done} className="h-2 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-ok transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${done}%` }} />
        </div>
        <TicketMark left={Math.min(90, Math.max(10, done))} />
      </div>
      <div aria-live="polite" className="mt-6 text-center">
        {ahead > 0 ? (
          <>
            <p className="font-semibold">{t('Số người đứng trước bạn')}</p>
            <p className="mt-2 font-display text-7xl font-semibold leading-none tabular-nums text-ok lg:text-8xl">{ahead}</p>
          </>
        ) : (
          <p className="py-4 font-display text-3xl font-medium text-ok">{t('Bạn là người tiếp theo')}</p>
        )}
        {queue.soldOut && <p className="mt-3 font-semibold text-danger">{t('Vé hiện đã được giữ hết, có thể còn vé được trả lại.')}</p>}
        {error && <p className="mt-3 text-sm font-semibold text-danger">{t('Mất kết nối. Đang kết nối lại, chỗ của bạn vẫn còn trong 2 phút.')}</p>}
      </div>
      <p className="mt-5 text-ink-2">
        <b className="text-ink">{t('Chú ý:')}</b> {t('Đến lượt, trang sẽ tự chuyển sang chọn vé. Bạn có 5 phút để chọn vé và 15 phút để thanh toán. Hãy giữ trang này mở; tải lại trang không mất chỗ.')}
      </p>
      <div className="mt-5 flex flex-col items-center gap-x-6 gap-y-1 text-sm tabular-nums text-muted sm:flex-row sm:justify-center">
        <p>{t('Mã hàng chờ:')} <b className="text-ink">{queue.code}</b></p>
        <p>{t('Cập nhật lần cuối:')} <b className="text-ink">{queue.serverNow.slice(11, 19)}</b></p>
      </div>
      <Button variant="light" size="lg" className="mt-5 w-full lg:mx-auto lg:w-auto" onClick={onLeave}>{t('Rời hàng chờ')}</Button>
    </>
  )
}

function YourTurn({ queue, onEnter }) {
  const { t } = useTranslation()
  const left = useCountdown(queue.deadline)
  const cb = useRef(onEnter)
  cb.current = onEnter
  useEffect(() => {
    const timer = setTimeout(() => cb.current(), TURN_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <Message title={t('Đến lượt bạn rồi!')} desc={t('Đang mở trang chọn vé. Bạn có 5 phút để chọn.')}>
      <p role="timer" aria-label={t('Thời gian chọn vé còn lại')} className="mt-5 text-center font-display text-6xl font-semibold tabular-nums text-ok">
        {pad(left.minutes)}:{pad(left.seconds)}
      </p>
      <Button variant="accent" size="lg" className="mt-8 w-full" onClick={onEnter}>{t('Chọn vé ngay')}</Button>
    </Message>
  )
}

function Message({ title, desc, children }) {
  return (
    <div className="py-8">
      <div role="status" className="text-center">
        <h2 className="font-display text-3xl font-medium">{title}</h2>
        {desc && <p className="mt-3 text-ink-2">{desc}</p>}
      </div>
      {children}
    </div>
  )
}

/**
 * Phòng chờ phủ toàn trang (thiết kế 2026-12-29-phong-cho). status: waiting | turn | none | closed (xem hooks/useEventQueue).
 * Nút quay lại chỉ rời trang, chỗ trong hàng còn 2 phút; "Rời hàng chờ" mới trả chỗ ngay.
 */
export default function WaitingRoom({ event, show, status, queue, error, gone, onJoin, onLeave, onEnter }) {
  const { t } = useTranslation()
  useWakeLock(status === 'waiting') // điện thoại tắt màn hình thì trang ngừng hỏi và mất chỗ
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])
  const back = slugPath(event.slug)
  const poster = event.posterUrl || event.introImages?.[0] || event.bannerUrl
  const heading = { waiting: t('Bạn đang trong hàng chờ'), turn: t('Đến lượt bạn') }[status] ?? t('Hàng chờ')

  return (
    <div role="region" aria-label={t('Hàng chờ')} className="fixed inset-x-0 bottom-0 top-[var(--hold-bar,0px)] z-[55] overflow-y-auto bg-[#0d1a13] text-ink">
      <div aria-hidden className="fixed inset-0 overflow-hidden">
        {poster && <img src={poster} alt="" className="size-full scale-110 object-cover blur-2xl" />}
        <div className="absolute inset-0 bg-[#0d1a13]/80" />
      </div>
      <div className="relative flex min-h-full flex-col">
        <header className="flex items-center gap-3.5 px-4 py-4 text-bg lg:px-12 lg:py-6">
          <Link to={back} aria-label={t('Quay lại sự kiện')} className="grid size-11 shrink-0 place-items-center rounded-full border border-bg/40 hover:border-bg">
            <ArrowLeft className="size-5" />
          </Link>
          <h1 className="font-display text-2xl font-medium lg:text-3xl">{heading}</h1>
        </header>
        <main className="flex flex-1 justify-center px-4 pb-6 lg:items-center lg:px-12 lg:pb-16">
          <div className="flex w-full max-w-[980px] overflow-hidden rounded-sm bg-surface">
            {poster && (
              <div className="relative hidden w-[330px] shrink-0 lg:block">
                <img src={poster} alt="" className="absolute inset-0 size-full object-cover" />
              </div>
            )}
            <div className="flex min-w-0 flex-1 flex-col p-5 lg:px-10 lg:py-8">
              <div className="rounded-sm border border-line p-3.5 text-center lg:rounded-none lg:border-0 lg:border-b lg:p-0 lg:pb-4 lg:text-left">
                <p className="font-display text-xl font-medium leading-snug lg:text-3xl">{event.title}</p>
                <p className="mt-1.5 inline-flex items-center gap-2 text-sm text-muted">
                  <CalendarDays aria-hidden className="size-4 shrink-0" /> {formatShow(show)}
                </p>
              </div>
              {status === 'waiting' && <InLine queue={queue} error={error} onLeave={onLeave} />}
              {status === 'turn' && <YourTurn queue={queue} onEnter={onEnter} />}
              {status === 'none' && (
                <Message title={t('Bạn đã rời hàng chờ')} desc={t('Trang đã ngừng cập nhật quá 2 phút nên chỗ của bạn được nhường cho người sau. Bạn có thể xếp hàng lại từ cuối hàng.')}>
                  <Button variant="accent" size="lg" className="mt-8 w-full" onClick={onJoin}>{t('Xếp hàng lại')}</Button>
                </Message>
              )}
              {status === 'closed' && (
                <Message title={error}>
                  <Button as={Link} to={gone ? '/' : back} variant="accent" size="lg" className="mt-8 w-full">{gone ? t('Về trang chủ') : t('Về trang sự kiện')}</Button>
                </Message>
              )}
              <p aria-hidden className="mt-auto flex items-center justify-center gap-2 pt-5 font-display text-2xl font-medium lg:hidden">
                <span className="size-2.5 rounded-full bg-accent" /> TicketNow
              </p>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
