import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, CircleCheck, Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Avatar from '@/components/auth/Avatar'
import TwoFactorBox from '@/components/auth/TwoFactorBox'
import LoginGate from '@/components/auth/LoginGate'
import { meetsPasswordRules, PasswordRules, TextField } from '@/components/auth/fields'
import { useVerifyEmail } from '@/components/auth/VerifyEmail'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import { useToast } from '@/components/common/Toast'
import { Stamp } from '@/components/common/widgets'
import AccountLayout from '@/components/layout/AccountLayout'
import { useAuth } from '@/context/AuthProvider'
import { api, upload } from '@/services/api'
import { toAvatarFile } from '@/utils/avatarImage'
import { formatVND } from '@/utils/format'
import { orderStatus } from '@/utils/status'
import { usePageTitle } from '@/hooks/usePageTitle'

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
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {items.map(([label, v]) => (
        <div key={label} className="rounded-sm border border-line bg-bg p-3 max-sm:last:col-span-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{label}</p>
          <p className="mt-1 font-display text-2xl font-medium tabular-nums">{v}</p>
        </div>
      ))}
    </div>
  )
}

/** linked: mã đơn dẫn tới trang chi tiết (chỉ ở trang tài khoản của chính mình). Đơn đang giữ chỗ dẫn tới khối Chờ thanh toán; đơn hết hạn không có gì để xem */
export function OrderList({ orders, linked = false }) {
  const { t } = useTranslation()
  if (!orders.length) return <p className="text-sm text-muted">{t('Chưa có đơn hàng nào.')}</p>
  return (
    <ul className="divide-y divide-line">
      {orders.map((o) => {
        const st = orderStatus(o.status)
        return (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
            <span className="min-w-0">
              <Link to={`/su-kien/${o.slug}`} className="block truncate py-2 font-semibold hover:underline md:py-0">{o.event}</Link>
              <span className="text-xs text-muted">
                {linked && o.status !== 'expired' ? (
                  <Link to={o.status === 'pending' ? '/ve-cua-toi' : `/ve-cua-toi/${o.id}`} className="inline-flex min-h-11 items-center font-semibold text-accent hover:underline md:min-h-0">#{o.id}</Link>
                ) : `#${o.id}`}{' '}
                · {fmtDate(o.createdAt)}
              </span>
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

const GENDERS = [['male', 'Nam'], ['female', 'Nữ'], ['other', 'Khác']]
/** Đổi email cần mật khẩu: mã xác nhận rút tiền gửi về email này */
const emailChanged = (form, u) => u.hasPassword && !u.emailLocked && form.email.trim().toLowerCase() !== (u.email || '')
const formOf = (u) => ({ name: u.name || '', email: u.email || '', phone: u.phone || '', birthDate: u.birthDate || '', gender: u.gender || '' })
const today = () => new Date().toLocaleDateString('sv-SE') // YYYY-MM-DD theo giờ máy

/** Ô nhập có nhãn phía trên; locked = email Google, không đổi được */
function Field({ locked, note, ...props }) {
  const { t } = useTranslation()
  return (
    <div className="o-nhap">
      <div className="relative">
        <TextField showLabel disabled={locked} {...props} />
        {locked && <CircleCheck className="absolute bottom-3.5 right-3 size-5 text-ok" aria-hidden />}
      </div>
      {locked && <p className="mt-1.5 text-xs text-muted">{t('Email đã được Google xác minh nên không đổi được.')}</p>}
      {!locked && note}
    </div>
  )
}

/** Trạng thái xác minh của email đã lưu, nằm dưới ô Email */
function EmailStatus({ verified, busy, onVerify }) {
  const { t } = useTranslation()
  if (verified) return <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-ok"><CircleCheck className="size-4" aria-hidden />{t('Đã xác minh')}</p>
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-xs">
      <span className="font-semibold text-danger">{t('Chưa xác minh')}</span>
      <button type="button" disabled={busy} onClick={onVerify} className="min-h-11 font-semibold text-accent underline underline-offset-4 disabled:text-muted">
        {busy ? t('Đang gửi…') : t('Xác minh ngay')}
      </button>
    </p>
  )
}

/** Ảnh đại diện + nút đổi ảnh (lưu ngay khi chọn) */
function AvatarPicker({ user, onChange }) {
  const { t } = useTranslation()
  const toast = useToast()
  const input = useRef(null)
  const [busy, setBusy] = useState(false)

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // chọn lại đúng ảnh cũ vẫn chạy
    if (!file) return
    setBusy(true)
    try {
      const small = await toAvatarFile(file).catch(() => null)
      if (!small) return toast(t('Không đọc được ảnh này. Hãy chọn ảnh JPG, PNG hoặc WebP.'))
      const { avatarUrl } = await upload('/auth/avatar', small)
      onChange(avatarUrl)
      toast(t('Đã đổi ảnh đại diện'))
    } catch (err) {
      toast(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative mx-auto w-fit">
      <Avatar user={user} className="size-28 font-display text-4xl font-medium" />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current.click()}
        aria-label={t('Đổi ảnh đại diện')}
        className="press absolute -bottom-1 -right-1 grid size-10 place-items-center rounded-full border border-bg bg-accent text-white"
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
      </button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="hidden" data-testid="avatar-input" />
    </div>
  )
}

/** Trang cá nhân của người dùng: /tai-khoan — ảnh đại diện, thông tin, đổi mật khẩu, hoạt động, đơn gần đây, hồ sơ BTC (nếu có) */
export default function ProfilePage() {
  const { t } = useTranslation()
  usePageTitle(t('Trang cá nhân'))
  const toast = useToast()
  const { user, ready, updateUser } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(formOf({}))
  const [pw, setPw] = useState({ current: '', password: '', confirm: '' })
  const [pwError, setPwError] = useState({}) // lỗi hiện ngay dưới ô sai
  const [emailPw, setEmailPw] = useState('')
  const [busy, setBusy] = useState('')
  const verify = useVerifyEmail(() => setData((d) => ({ ...d, user: { ...d.user, emailVerified: true } })))

  const load = useCallback(() => {
    api('/auth/profile')
      .then((d) => {
        setData(d)
        setForm(formOf(d.user))
      })
      .catch((e) => setError(e.message))
  }, [])
  useEffect(() => {
    if (user) load()
  }, [user?.id, load]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <Container className="py-20 text-center text-sm text-muted">{t('Đang tải…')}</Container>
  if (!user) return <Container className="py-10"><LoginGate title={t('Đăng nhập để xem trang cá nhân')} desc={t('Quản lý thông tin tài khoản và đơn hàng của bạn.')} /></Container>

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const save = async (e) => {
    e.preventDefault()
    setBusy('profile')
    try {
      const d = await api('/auth/profile', { method: 'PATCH', body: emailChanged(form, data.user) ? { ...form, currentPassword: emailPw } : form })
      setData(d)
      setForm(formOf(d.user))
      setEmailPw('')
      updateUser({ ...user, name: d.user.name, email: d.user.email, phone: d.user.phone, emailVerified: d.user.emailVerified })
      toast(t('Đã lưu thông tin cá nhân'))
    } catch (err) {
      toast(err.message)
    } finally {
      setBusy('')
    }
  }
  const changePw = async (e) => {
    e.preventDefault()
    const wrong = !meetsPasswordRules(pw.password) ? { password: 'Mật khẩu mới chưa đủ các yêu cầu bên dưới' } : pw.password !== pw.confirm ? { confirm: 'Mật khẩu nhập lại không khớp' } : {}
    setPwError(wrong)
    if (Object.keys(wrong).length) return
    setBusy('pw')
    try {
      await api('/auth/password', { method: 'POST', body: { current: pw.current, password: pw.password } })
      setPw({ current: '', password: '', confirm: '' })
      toast(t('Đã đổi mật khẩu'))
    } catch (err) {
      if (err.status === 400) setPwError({ [err.message === 'Mật khẩu hiện tại không đúng' ? 'current' : 'password']: err.message })
      else toast(err.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <AccountLayout title={t('Thông tin tài khoản')}>
      {error && <p className="mb-6 rounded-sm border border-danger bg-danger/10 px-4 py-3 text-sm font-semibold text-danger">{error}</p>}
      {!data && !error && <Loader2 className="mx-auto my-16 size-8 animate-spin text-muted" />}
      {data && (
        <>
          <Box title={t('Thông tin cá nhân')}>
          <form onSubmit={save} className="grid gap-5 sm:grid-cols-2 [&>:not(.o-nhap)]:sm:col-span-2">
            <AvatarPicker user={user} onChange={(avatarUrl) => updateUser({ ...user, avatarUrl })} />
            <p className="text-center text-sm text-muted">{t('Thông tin chính xác giúp bạn mua vé nhanh hơn và xác thực vé khi cần.')}</p>
            <Field label="Họ và tên" autoComplete="name" maxLength={80} value={form.name} onChange={set('name')} />
            <Field label="Số điện thoại" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} />
            <Field label="Email" type="email" autoComplete="email" locked={data.user.emailLocked} value={form.email} onChange={set('email')}
              note={data.user.email && form.email.trim().toLowerCase() === data.user.email && <EmailStatus verified={data.user.emailVerified} busy={verify.busy} onVerify={verify.start} />} />
            {emailChanged(form, data.user) && (
              <div className="space-y-1.5">
                <TextField showLabel label="Mật khẩu hiện tại để đổi email" type="password" autoComplete="current-password" value={emailPw} onChange={(e) => setEmailPw(e.target.value)} />
                <p className="text-xs text-muted">{t('Vé và mã xác nhận rút tiền sẽ gửi tới email mới, nên cần chắc chắn là bạn đang đổi.')}</p>
              </div>
            )}
            <Field label="Ngày sinh" type="date" autoComplete="bday" min="1900-01-01" max={today()} value={form.birthDate} onChange={set('birthDate')} />
            <fieldset className="o-nhap">
              <legend className="mb-1.5 text-sm font-semibold">{t('Giới tính')}</legend>
              <div className="flex gap-6">
                {GENDERS.map(([id, label]) => (
                  <label key={id} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                    <input type="radio" name="gender" value={id} checked={form.gender === id} onChange={set('gender')} className="size-4 accent-accent" />
                    {t(label)}
                  </label>
                ))}
              </div>
            </fieldset>
            <Button type="submit" variant="accent" className="w-full" disabled={busy === 'profile'}>{busy === 'profile' ? t('Đang lưu…') : t('Lưu thay đổi')}</Button>
          </form>
          </Box>
          {verify.dialog}

          <div className="mt-6 space-y-6">
            {/* Tài khoản tạo bằng Google không có mật khẩu → không hiện phần đổi mật khẩu */}
            {data.user.hasPassword && (
              <Box title={t('Đổi mật khẩu')}>
                <form onSubmit={changePw} className="max-w-sm space-y-4">
                  <TextField showLabel error={pwError.current} label="Mật khẩu hiện tại" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw((p) => ({ ...p, current: e.target.value }))} />
                  <TextField showLabel error={pwError.password} label="Mật khẩu mới" type="password" autoComplete="new-password" value={pw.password} onChange={(e) => setPw((p) => ({ ...p, password: e.target.value }))} />
                  <PasswordRules value={pw.password} />
                  <TextField showLabel error={pwError.confirm} label="Nhập lại mật khẩu mới" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} />
                  <p className="text-xs text-muted">{t('Đổi xong, các thiết bị khác sẽ bị đăng xuất.')}</p>
                  <Button type="submit" variant="dark" disabled={busy === 'pw' || !pw.current || !pw.password || !pw.confirm}>{busy === 'pw' ? t('Đang đổi…') : t('Đổi mật khẩu')}</Button>
                </form>
              </Box>
            )}
            {user.role === 'admin' && (
              <Box title={t('Xác thực 2 lớp')}>
                <TwoFactorBox />
              </Box>
            )}
            <Box title={t('Hoạt động')}>
              <StatRow stats={data.stats} />
            </Box>
            {data.organizer && (
              <Box title={t('Hồ sơ Ban tổ chức')} action={<Link to={`/ban-to-chuc/ho-so/${data.organizer.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">{t('Xem trang công khai →')}</Link>}>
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
            <Box title={t('Đơn hàng gần đây')} action={<Link to="/ve-cua-toi" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">{t('Tất cả →')}</Link>}>
              <OrderList orders={data.recentOrders} linked />
            </Box>
          </div>
        </>
      )}
    </AccountLayout>
  )
}
