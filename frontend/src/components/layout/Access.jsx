import { Loader2, LogOut, ShieldAlert } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthProvider'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'

/** Khung trang đơn giản cho các màn hình chặn quyền */
function Frame({ children }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 block text-center font-display text-3xl font-medium tracking-tight">
          Ticket<span className="text-accent">Now</span>
        </Link>
        {children}
      </div>
    </div>
  )
}

export function FullLoader() {
  return (
    <div className="grid min-h-dvh place-items-center bg-bg">
      <Loader2 className="size-8 animate-spin text-muted" />
    </div>
  )
}

/** Chưa đăng nhập */
export function SignInScreen({ badge, title, desc, allowRegister = true }) {
  const { openAuth } = useAuth()
  return (
    <Frame>
      <div className="rounded-sm border border-line bg-surface p-8 text-center">
        <span className="inline-block rounded-sm border border-accent px-3 py-1 text-xs font-semibold uppercase tracking-[0.1em] text-accent">{badge}</span>
        <h1 className="mt-4 font-display text-3xl font-medium tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted">{desc}</p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button variant="accent" onClick={() => openAuth('login')}>
            Đăng nhập
          </Button>
          {allowRegister && (
            <Button variant="light" onClick={() => openAuth('register')}>
              Tạo tài khoản
            </Button>
          )}
        </div>
        <Link to="/" className="mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-muted hover:text-ink">
          ← Về trang mua vé
        </Link>
      </div>
    </Frame>
  )
}

/** Đã đăng nhập nhưng không đủ quyền */
export function ForbiddenScreen({ title = 'Không có quyền truy cập', desc }) {
  const { user, logout } = useAuth()
  return (
    <Frame>
      <div className="rounded-sm border border-line bg-surface p-8 text-center">
        <ShieldAlert className="mx-auto size-12 text-accent" />
        <h1 className="mt-3 font-display text-3xl font-medium tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted">{desc}</p>
        <p className="mt-4 text-xs text-muted">
          Đang đăng nhập: <b className="text-ink">{user?.email || user?.phone}</b>
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button as={Link} to="/" variant="accent">
            Về trang mua vé
          </Button>
          <Button variant="light" onClick={logout}>
            Đăng nhập tài khoản khác
          </Button>
        </div>
      </div>
    </Frame>
  )
}

/** Dòng tài khoản ở cuối sidebar bảng điều khiển */
export function AccountRow() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  return (
    <div className="mt-4 flex items-center gap-3 rounded-sm border border-bg/20 p-3 text-bg">
      <span className="grid size-9 shrink-0 place-items-center rounded-full border border-bg bg-bg text-sm text-ink font-semibold">
        {user?.name?.trim()?.[0]?.toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{user?.name}</p>
        <Link to="/" className="inline-flex min-h-11 items-center text-xs text-bg/70 underline-offset-2 lg:min-h-0 hover:text-white hover:underline">
          Về trang mua vé
        </Link>
      </div>
      <button
        type="button"
        aria-label="Đăng xuất"
        title="Đăng xuất"
        onClick={async () => {
          await logout()
          toast('Đã đăng xuất')
          navigate('/')
        }}
        className="grid size-11 shrink-0 place-items-center rounded-sm border border-bg/30 lg:size-9 hover:border-bg hover:text-white"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  )
}
