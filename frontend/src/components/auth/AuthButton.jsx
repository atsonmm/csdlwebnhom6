import { useNavigate } from 'react-router-dom'
import { useCallback, useRef, useState } from 'react'
import { ChevronDown, CreditCard, LayoutDashboard, LogOut, ShieldCheck, Ticket, User } from 'lucide-react'
import { useClickOutside, useEscapeKey } from '@/hooks'
import { cn } from '@/utils/utils'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { useAuth } from '../../context/AuthProvider'
import { useTranslation } from 'react-i18next'

const initials = (name) => {
  const w = name.trim().split(/\s+/)
  return ((w[0]?.[0] || '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase()
}

const MENU = [
  { icon: Ticket, label: 'Vé của tôi', to: '/ve-cua-toi' },
  { icon: CreditCard, label: 'Thẻ thành viên' },
  { icon: User, label: 'Trang cá nhân', to: '/tai-khoan' },
]

/**
 * Chưa đăng nhập: nút "Đăng nhập · Đăng ký" mở modal.
 * Đã đăng nhập: avatar + dropdown (hoặc khối tài khoản khi variant="block" trong menu mobile).
 */
export default function AuthButton({ variant = 'inline', className, onAction }) {
  const { t } = useTranslation()
  const { user, openAuth, logout } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(ref, close, open)
  useEscapeKey(close, open)

  const doLogout = () => {
    logout()
    setOpen(false)
    onAction?.()
    toast(t('Đã đăng xuất. Hẹn gặp lại!'))
  }

  if (!user) {
    return (
      <Button
        variant="accent"
        size={variant === 'block' ? 'lg' : 'md'}
        className={className}
        onClick={() => {
          onAction?.()
          openAuth('login')
        }}
      >
        {t('Đăng nhập · Đăng ký')}
      </Button>
    )
  }

  const menu = [
    ...(user.role === 'admin' ? [{ icon: ShieldCheck, label: 'Quản trị sàn', to: '/quan-tri' }] : []),
    ...(user.role === 'organizer' ? [{ icon: LayoutDashboard, label: 'Kênh Ban tổ chức', to: '/ban-to-chuc' }] : []),
    ...MENU,
  ]

  const avatar = (
    <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-accent text-xs text-white font-semibold">
      {initials(user.name)}
    </span>
  )

  if (variant === 'block') {
    return (
      <div className={cn('flex items-center gap-3', className)}>
        {avatar}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{user.name}</p>
          <p className="truncate text-xs text-muted">{user.email || user.phone}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => { onAction?.(); navigate('/tai-khoan') }}>
          <User className="size-3.5" /> {t('Cá nhân')}
        </Button>
        <Button variant="accent" size="sm" onClick={() => { onAction?.(); navigate('/ve-cua-toi') }}>
          <Ticket className="size-3.5" /> {t('Vé')}
        </Button>
        <Button variant="outline" size="sm" onClick={doLogout}>
          <LogOut className="size-3.5" /> {t('Đăng xuất')}
        </Button>
      </div>
    )
  }

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="press flex h-10 items-center gap-2 rounded-sm border border-line bg-surface pl-1 pr-2.5"
      >
        {avatar}
        <span className="max-w-28 truncate text-sm font-bold">{user.name}</span>
        <ChevronDown className={cn('size-4 transition-transform', open && '')} />
      </button>

      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-56 animate-pop overflow-hidden rounded-sm border border-line bg-surface">
          <div className="border-b border-dashed border-line px-3 py-2.5">
            <p className="truncate text-sm font-bold">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email || user.phone}</p>
          </div>
          {menu.map(({ icon: Icon, label, to }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                if (to) navigate(to)
                else toast(t('“{{label}}” sẽ có trong phiên bản sau', { label: t(label) }))
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm transition-colors hover:bg-line"
            >
              <Icon className="size-4" /> {t(label)}
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            onClick={doLogout}
            className="flex w-full items-center gap-2.5 border-t border-line px-3 py-2.5 text-left text-sm font-semibold text-danger transition-colors hover:bg-danger hover:text-bg"
          >
            <LogOut className="size-4" /> {t('Đăng xuất')}
          </button>
        </div>
      )}
    </div>
  )
}
