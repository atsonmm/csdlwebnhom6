import { useCallback, useEffect, useState } from 'react'
import { LayoutDashboard, ShieldCheck, Ticket } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import LoginGate from '@/components/auth/LoginGate'
import { TextField } from '@/components/auth/fields'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import { useToast } from '@/components/common/Toast'
import { Stamp } from '@/components/common/widgets'
import { useAuth } from '@/context/AuthProvider'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import { orderStatus } from '@/utils/status'

export const ROLE_LABEL = { customer: 'Khách hàng', organizer: 'Ban tổ chức', admin: 'Quản trị viên' }
export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—')

function Box({ title, action, children }) {
  return (
    <section className="rounded-sm border border-line bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 className="font-display text-xl font-medium">{title}</h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  )
}

export function StatRow({ stats }) {
  const { t } = useTranslation()
  const items = [
    [t('Đơn đã thanh toán'), stats.orders],
    [t('Vé đã mua'), stats.tickets],
    [t('Tổng chi tiêu'), formatVND(stats.spent)],
  ]
  return (
    <div className="grid grid-cols-3 gap-3">
      {items.map(([label, v]) => (
        <div key={label} className="rounded-sm border border-line bg-bg p-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{label}</p>
          <p className="mt-1 font-display text-2xl font-medium tabular-nums">{v}</p>
        </div>
      ))}
    </div>
  )
}

export function OrderList({ orders }) {
  const { t } = useTranslation()
  if (!orders.length) return <p className="text-sm text-muted">{t('Chưa có đơn hàng nào.')}</p>
  return (
    <ul className="divide-y divide-line">
      {orders.map((o) => {
        const st = orderStatus(o.status)
        return (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
            <span className="min-w-0">
              <Link to={`/su-kien/${o.slug}`} className="block truncate font-semibold hover:underline">{o.event}</Link>
              <span className="text-xs text-muted">#{o.id} · {fmtDate(o.createdAt)}</span>
            </span>
            <span className="flex items-center gap-2">
              <span className="tabular-nums">{formatVND(o.total)}</span>
              <Stamp tone={st.tone}>{t(st.label)}</Stamp>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/** Trang cá nhân của người dùng: /tai-khoan — thông tin, sửa hồ sơ, đổi mật khẩu, đơn gần đây, hồ sơ BTC (nếu có) */
export default function ProfilePage() {
  const { t } = useTranslation()
  const toast = useToast()
  const { user, ready, updateUser } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', email: '', phone: '' })
  const [pw, setPw] = useState({ current: '', password: '', confirm: '' })
  const [busy, setBusy] = useState('')

  const load = useCallback(() => {
    api('/auth/profile')
      .then((d) => {
        setData(d)
        setForm({ name: d.user.name || '', email: d.user.email || '', phone: d.user.phone || '' })
      })
      .catch((e) => setError(e.message))
  }, [])
  useEffect(() => {
    if (user) load()
  }, [user?.id, load]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <Container className="py-20 text-center text-sm text-muted">{t('Đang tải…')}</Container>
  if (!user) return <Container className="py-10"><LoginGate title={t('Đăng nhập để xem trang cá nhân')} desc={t('Quản lý thông tin tài khoản và đơn hàng của bạn.')} /></Container>

  const save = async (e) => {
    e.preventDefault()
    setBusy('profile')
    try {
      const d = await api('/auth/profile', { method: 'PATCH', body: form })
      setData(d)
      updateUser({ ...user, name: d.user.name, email: d.user.email, phone: d.user.phone })
      toast(t('Đã lưu thông tin cá nhân'))
    } catch (err) {
      toast(err.message)
    } finally {
      setBusy('')
    }
  }
  const changePw = async (e) => {
    e.preventDefault()
    if (pw.password !== pw.confirm) return toast(t('Mật khẩu nhập lại không khớp'))
    setBusy('pw')
    try {
      await api('/auth/password', { method: 'POST', body: { current: pw.current, password: pw.password } })
      setPw({ current: '', password: '', confirm: '' })
      toast(t('Đã đổi mật khẩu'))
    } catch (err) {
      toast(err.message)
    } finally {
      setBusy('')
    }
  }

  const initials = user.name.trim().split(/\s+/).map((w) => w[0]).filter(Boolean)
  return (
    <Container className="py-6 md:py-10">
      <div className="flex flex-wrap items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-full border border-line bg-accent font-display text-2xl text-white">
          {((initials[0] || '') + (initials.length > 1 ? initials[initials.length - 1] : '')).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl font-medium tracking-tight md:text-4xl">{user.name}</h1>
          <p className="mt-1 text-sm text-muted">
            {t(ROLE_LABEL[user.role] || user.role)} · {t('Tham gia từ')} {fmtDate(data?.user.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button as={Link} to="/ve-cua-toi" variant="accent" size="sm"><Ticket className="size-4" /> {t('Vé của tôi')}</Button>
          {user.role === 'organizer' && <Button as={Link} to="/ban-to-chuc" variant="outline" size="sm"><LayoutDashboard className="size-4" /> {t('Kênh Ban tổ chức')}</Button>}
          {user.role === 'admin' && <Button as={Link} to="/quan-tri" variant="outline" size="sm"><ShieldCheck className="size-4" /> {t('Quản trị sàn')}</Button>}
        </div>
      </div>

      {error && <p className="mt-6 rounded-sm border border-danger bg-danger/10 px-4 py-3 text-sm font-semibold text-danger">{error}</p>}

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-6">
          <Box title={t('Thông tin cá nhân')}>
            <form onSubmit={save} className="space-y-4">
              <TextField label="Họ và tên" autoComplete="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              <TextField label="Email" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
              <TextField label="Số điện thoại" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
              <Button type="submit" variant="dark" disabled={busy === 'profile'}>{busy === 'profile' ? t('Đang lưu…') : t('Lưu thay đổi')}</Button>
            </form>
          </Box>
          <Box title={t('Đổi mật khẩu')}>
            <form onSubmit={changePw} className="space-y-4">
              <TextField label="Mật khẩu hiện tại" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw((p) => ({ ...p, current: e.target.value }))} />
              <TextField label="Mật khẩu mới" type="password" autoComplete="new-password" hint="Tối thiểu 8 ký tự" value={pw.password} onChange={(e) => setPw((p) => ({ ...p, password: e.target.value }))} />
              <TextField label="Nhập lại mật khẩu mới" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} />
              <Button type="submit" variant="dark" disabled={busy === 'pw' || !pw.current || !pw.password}>{busy === 'pw' ? t('Đang đổi…') : t('Đổi mật khẩu')}</Button>
            </form>
          </Box>
        </div>

        <div className="space-y-6">
          {data && (
            <Box title={t('Hoạt động')}>
              <StatRow stats={data.stats} />
            </Box>
          )}
          {data?.organizer && (
            <Box title={t('Hồ sơ Ban tổ chức')} action={<Link to={`/ban-to-chuc/ho-so/${data.organizer.id}`} className="text-sm font-semibold text-accent hover:underline">{t('Xem trang công khai →')}</Link>}>
              <div className="flex gap-4">
                {data.organizer.logoUrl && <img src={data.organizer.logoUrl} alt="" className="size-16 shrink-0 rounded-sm border border-line object-cover" />}
                <div className="min-w-0 text-sm">
                  <p className="font-display text-xl font-medium">{data.organizer.orgName}</p>
                  <p className="mt-1 text-muted">{data.organizer.description || t('Chưa có giới thiệu.')}</p>
                  <p className="mt-2 text-xs text-muted">{t('Điện thoại')}: {data.organizer.phone || '—'}</p>
                </div>
              </div>
            </Box>
          )}
          {data && (
            <Box title={t('Đơn hàng gần đây')} action={<Link to="/ve-cua-toi" className="text-sm font-semibold text-accent hover:underline">{t('Tất cả →')}</Link>}>
              <OrderList orders={data.recentOrders} />
            </Box>
          )}
        </div>
      </div>
    </Container>
  )
}
