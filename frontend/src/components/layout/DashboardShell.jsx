import { useState } from 'react'
import { Menu, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useLockBodyScroll } from '@/hooks'
import { cn } from '@/utils/utils'
import { usePageTitle } from '@/hooks/usePageTitle'

/**
 * Khung chung của bảng điều khiển: sidebar tối bên trái + nội dung.
 * nav: [{ id, label, badge }]; footer: khối cuối sidebar (số dư, hàng chờ ảo…)
 */
export default function DashboardShell({ role, roleTone = 'tomato', nav, active, onNav, footer, eyebrow, title, action, quickLink, children }) {
  const [open, setOpen] = useState(false)
  useLockBodyScroll(open)

  usePageTitle(nav.find((n) => n.id === active)?.label ?? title)

  const sidebar = (
    <div className="flex h-full flex-col gap-6 p-5">
      <div className="flex items-start justify-between">
        <div>
          <Link to="/" className="font-display text-2xl font-medium tracking-tight text-bg">
            Ticket<span className="text-bg/70">Now</span>
          </Link>
          <span
            className={cn(
              'mt-4 block w-max rounded-sm border px-3 py-1 text-xs font-semibold uppercase tracking-[0.1em]',
              roleTone === 'tomato' ? 'border-bg/50 text-bg' : 'border-bg/30 text-bg/80',
            )}
          >
            {role}
          </span>
        </div>
        <button type="button" aria-label="Đóng menu" onClick={() => setOpen(false)} className="grid size-11 place-items-center rounded-sm border border-bg/30 text-bg lg:hidden">
          <X className="size-5" />
        </button>
      </div>

      <nav aria-label="Điều hướng bảng điều khiển">
        <ul className="space-y-1.5">
          {nav.map((n) => {
            const isActive = n.id === active
            return (
              <li key={n.id}>
                <button
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    onNav(n.id)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-sm border px-4 py-3 text-left font-semibold transition',
                    isActive ? 'border-bg bg-bg text-ink' : 'border-transparent text-bg hover:bg-bg/10',
                  )}
                >
                  {n.label}
                  {n.badge != null && <span className={cn('tabular-nums text-xs font-semibold', isActive ? 'text-ink' : 'text-bg/70')}>{n.badge}</span>}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="mt-auto">{footer}</div>
    </div>
  )

  return (
    <div className="min-h-dvh bg-bg lg:grid lg:grid-cols-[280px_1fr]">
      {/* Sidebar màn hình rộng */}
      <aside className="hidden bg-dark lg:sticky lg:top-0 lg:block lg:h-dvh lg:overflow-y-auto">{sidebar}</aside>

      {/* Thanh trên + drawer cho điện thoại */}
      <div className="sticky top-0 z-30 flex items-center justify-between bg-dark px-4 py-3 lg:hidden">
        <Link to="/" className="inline-flex min-h-11 items-center font-display text-xl font-medium text-bg">
          Ticket<span className="text-bg/70">Now</span>
        </Link>
        <div className="flex items-center gap-2">
          {quickLink && (<Link to={quickLink.to} className="inline-flex h-11 items-center rounded-sm bg-bg px-4 text-sm font-semibold text-ink">{quickLink.label}</Link>)}
          <button type="button" aria-label="Mở menu" onClick={() => setOpen(true)} className="grid size-11 place-items-center rounded-sm border border-bg/30 text-bg">
          <Menu className="size-5" />
        </button>
        </div>
      </div>
      <div className={cn('fixed inset-0 z-50 lg:hidden', !open && 'pointer-events-none')} inert={!open}>
        <div onClick={() => setOpen(false)} className={cn('absolute inset-0 bg-ink/60 transition-opacity', open ? 'opacity-100' : 'opacity-0')} />
        <aside className={cn('absolute left-0 top-0 h-full w-[86%] max-w-xs overflow-y-auto bg-dark transition-transform duration-300', open ? 'translate-x-0' : '-translate-x-full')}>
          {sidebar}
        </aside>
      </div>

      <main className="min-w-0">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-line px-5 pb-6 pt-6 sm:px-8 lg:px-10">
          <div>
            <p className="[overflow-wrap:anywhere] text-xs font-medium uppercase tracking-[0.1em] text-muted">{eyebrow}</p>
            <h1 className="mt-1 font-display text-3xl font-medium leading-tight tracking-tight sm:text-[44px]">{title}</h1>
          </div>
          {action}
        </header>
        <div className="space-y-8 px-5 py-8 sm:px-8 lg:px-10">{children}</div>
      </main>
    </div>
  )
}
