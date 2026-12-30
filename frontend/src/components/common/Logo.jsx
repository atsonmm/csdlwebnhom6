import { Link, useLocation } from 'react-router-dom'
import { cn } from '@/utils/utils'
import { useTranslation } from 'react-i18next'

/**
 * Logo chữ serif: chấm tròn xanh rêu phía trước tên.
 * variant="plain" dùng cho footer nền tối (chữ sáng, không chấm).
 */
export default function Logo({ variant = 'ticket', href = '/', asStatic = false, className }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  // Đang ở đúng trang đích thì đường dẫn không đổi nên trang không tự cuộn: phải tự đưa về đầu trang
  const toTop = () => {
    if (pathname === href) window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  if (asStatic) {
    // Không bấm được (khung thanh toán tập trung): tránh rời đơn đang giữ chỗ nhầm
    return (
      <span className={cn('inline-flex min-h-11 shrink-0 items-center gap-2 font-display text-2xl font-semibold tracking-tight text-ink', className)}>
        <span aria-hidden className="size-2.5 rounded-full bg-accent" />
        TicketNow
      </span>
    )
  }
  if (variant === 'plain') {
    return (
      <Link to={href} onClick={toTop} className={cn('font-display text-2xl font-medium tracking-tight', className)}>
        {t('TicketNow')}
      </Link>
    )
  }

  return (
    <Link
      to={href}
      onClick={toTop}
      aria-label={t('TicketNow — Trang chủ')}
      className={cn('inline-flex min-h-11 shrink-0 items-center gap-2 font-display text-2xl font-medium tracking-tight text-ink', className)}
    >
      <span aria-hidden className="size-2.5 rounded-full bg-accent" />
      <span>
        Ticket<span>Now</span>
      </span>
    </Link>
  )
}