import { CalendarHeart, ChevronRight, Heart, Repeat, Ticket, UserRound } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Avatar from '@/components/auth/Avatar'
import Container from '@/components/common/Container'
import { useAuth } from '@/context/AuthProvider'
import { cn } from '@/utils/utils'

const MENU = [
  { icon: UserRound, label: 'Cài đặt tài khoản', to: '/tai-khoan', page: 'Thông tin tài khoản' },
  { icon: Ticket, label: 'Đơn hàng của tôi', to: '/ve-cua-toi', page: 'Vé của tôi' },
  { icon: Repeat, label: 'Bán lại vé', to: '/ban-lai-ve' },
  { icon: Heart, label: 'Đã lưu', to: '/da-luu' },
  { icon: CalendarHeart, label: 'Sự kiện của tôi', to: '/ban-to-chuc?muc=events' },
]

/** Khung các trang tài khoản (đã đăng nhập): đường dẫn, menu trái, tiêu đề. Trên điện thoại menu nằm ngang phía trên */
export default function AccountLayout({ title, children }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { pathname } = useLocation()
  // Trang con (vd. /ve-cua-toi/<mã đơn>) vẫn sáng mục cha
  const inside = (to) => pathname === to || pathname.startsWith(`${to}/`)
  const current = MENU.find((m) => inside(m.to))

  return (
    <Container className="py-6 md:py-10">
      <nav aria-label={t('Đường dẫn trang')} className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <Link to="/" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">{t('Trang chủ')}</Link>
        {current && t(current.label) !== title && <><ChevronRight className="size-3.5" aria-hidden />{current.to === pathname ? <span>{t(current.label)}</span> : <Link to={current.to} className="inline-flex min-h-11 items-center hover:text-ink hover:underline">{t(current.label)}</Link>}</>}
        <ChevronRight className="size-3.5" aria-hidden />
        <span aria-current="page" className="font-semibold text-ink">{title}</span>
      </nav>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
        <aside className="min-w-0">
          <div className="flex items-center gap-3">
            <Avatar user={user} className="size-11 text-sm" />
            <div className="min-w-0">
              <p className="text-xs text-muted">{t('Tài khoản của')}</p>
              <p className="truncate font-bold">{user.name}</p>
            </div>
          </div>
          <nav aria-label={t('Menu tài khoản')} className="mt-4 grid grid-cols-5 gap-0.5 sm:gap-1 border-b border-line pb-2 lg:block lg:space-y-1 lg:border-0 lg:pb-0">
            {MENU.map(({ icon: Icon, label, to, page }) => {
              const active = inside(to)
              return (
                <div key={to} className="min-w-0">
                  <Link
                    to={to}
                    aria-current={to === pathname ? 'page' : active ? 'true' : undefined}
                    className={cn(
                      'flex h-full min-h-11 flex-col items-center justify-center gap-1 rounded-sm px-0.5 py-2 text-center text-xs font-semibold leading-tight transition-colors sm:text-sm lg:h-11 lg:flex-row lg:justify-start lg:gap-2.5 lg:px-3 lg:text-left',
                      active ? 'bg-accent/10 text-accent' : 'text-ink hover:bg-line/60',
                    )}
                  >
                    <Icon className="size-4 shrink-0" /> {t(label)}
                  </Link>
                  {active && page && <p className="hidden py-1.5 pl-[38px] text-sm text-accent lg:block">{t(page)}</p>}
                </div>
              )
            })}
          </nav>
        </aside>

        <div className="min-w-0">
          <h1 className="border-b border-line pb-4 font-display text-3xl font-medium tracking-tight md:text-4xl">{title}</h1>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </Container>
  )
}
