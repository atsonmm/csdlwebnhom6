import { useState } from 'react'
import { PolicyDialog } from '@/components/legal/Policy'
import { AlertCircle, ArrowLeft, MailCheck, X } from 'lucide-react'
import { api } from '@/services/api'
import { useEscapeKey, useLockBodyScroll } from '@/hooks'
import { cn } from '@/utils/utils'
import { personError } from '@/utils/validators'
import { useToast } from '@/components/common/Toast'
import { CodeStep, useMoneyCode } from '@/components/common/MoneyCode'
import { PasswordStrength, SubmitButton, TextField, validateIdentifier, validateNewEmail, validatePassword } from './fields'
import GoogleSignIn from './GoogleSignIn'
import { SpamHint } from './MailNotice'
import { useTranslation } from 'react-i18next'

const TITLES = {
  login: { title: 'Đăng nhập', sub: 'Chào mừng trở lại! Vé đang chờ bạn.' },
  register: { title: 'Đăng ký', sub: 'Tạo tài khoản để săn vé nhanh hơn.' },
  forgot: { title: 'Quên mật khẩu', sub: 'Đừng lo, lấy lại chỉ mất một phút.' },
  reset: { title: 'Mật khẩu mới', sub: 'Đặt mật khẩu mới cho tài khoản của bạn.' },
}

/* ==================== Hình minh hoạ vé ở header ==================== */
function TicketArt() {
  return (
    <div aria-hidden className="pointer-events-none absolute -bottom-3 right-5 h-28 w-32 sm:right-8">
      <div className="absolute bottom-0 right-2 h-20 w-28 rounded-sm border border-line bg-line" />
      <div className="absolute bottom-3 right-6 flex h-20 w-28 items-center rounded-sm border border-line bg-accent">
        <span className="absolute -left-[9px] top-1/2 size-4 -translate-y-1/2 rounded-full border border-line bg-ok" />
        <span className="flex-1 text-center font-display text-3xl font-medium text-white">N</span>
        <span className="h-full border-l border-dashed border-line" />
        <span className="w-8 text-center tabular-nums text-[11px] font-semibold leading-tight text-white">
          VIP
          <br />№1
        </span>
      </div>
      <span className="absolute -top-1 left-0 animate-pulse text-2xl text-accent">✦</span>
      <span className="absolute left-8 top-6 text-sm text-bg">✦</span>
    </div>
  )
}

/** Thông báo lỗi từ máy chủ */
function FormError({ message }) {
  const { t: tr } = useTranslation()
  if (!message) return null
  return (
    <p role="alert" className="flex animate-pop items-start gap-2 rounded-sm border border-danger bg-danger/10 px-3 py-2.5 text-sm font-medium text-danger">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      {tr(message)}
    </p>
  )
}

/** Hook dùng chung cho các form: trạng thái gửi + lỗi máy chủ */
function useSubmit() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const run = async (fn) => {
    setLoading(true)
    setError('')
    try {
      await fn()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }
  return { loading, error, setError, run }
}

/** Ô nhập mã của ứng dụng Authenticator (tài khoản bật xác thực 2 lớp) */
function OtpField({ value, onChange }) {
  const { t: tr } = useTranslation()
  return (
    <TextField
      label={tr('Mã xác thực 6 số')}
      hint={tr('Mở ứng dụng Authenticator trên điện thoại để lấy mã.')}
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={7}
      autoFocus
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

/* ==================== Google ==================== */
/** Form thường, bên dưới là nút Google; email đã có tài khoản mật khẩu (409) → hỏi mật khẩu một lần để liên kết. children: form thường, ẩn khi đang liên kết */
function WithGoogle({ onViewChange, onSuccess, children }) {
  const { t: tr } = useTranslation()
  const toast = useToast()
  const [credential, setCredential] = useState(null) // khác null: đang chờ mật khẩu để liên kết
  const [password, setPassword] = useState('')
  const [otp, setOtp] = useState(null) // khác null: máy chủ đang đòi mã xác thực 2 lớp
  const { loading, error, setError, run } = useSubmit()

  const signIn = (token, pass) =>
    run(async () => {
      try {
        const { user, mailed, otpRequired } = await api('/auth/google', { method: 'POST', body: { credential: token, password: pass, ...(otp && { otp }) } })
        if (otpRequired) {
          setCredential(token)
          setOtp('')
          return
        }
        onSuccess(user, mailed)
        toast(tr('Xin chào, {{name}}! 🎉', { name: user.name }))
      } catch (err) {
        if (err.status !== 409) throw err
        setCredential(token)
      }
    })

  const ready = otp === null ? password : otp
  if (credential) {
    return (
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (ready) signIn(credential, password)
        }}
      >
        {otp === null && <p className="text-sm text-muted">{tr('Email này đã có tài khoản. Nhập mật khẩu của tài khoản để liên kết với Google.')}</p>}
        <FormError message={error} />
        {otp === null ? (
          <TextField label={tr('Nhập mật khẩu')} type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => { setPassword(e.target.value); setError('') }} />
        ) : (
          <OtpField value={otp} onChange={(v) => { setOtp(v); setError('') }} />
        )}
        <SubmitButton disabled={!ready} loading={loading}>
          {loading ? tr('Đang đăng nhập…') : otp === null ? tr('Liên kết và đăng nhập') : tr('Tiếp tục')}
        </SubmitButton>
        <button type="button" onClick={() => onViewChange('forgot')} className="mx-auto block text-sm font-semibold text-muted hover:text-ink">
          {tr('Quên mật khẩu?')}
        </button>
      </form>
    )
  }
  return (
    <>
      {children}
      <GoogleSignIn onCredential={(token) => signIn(token, '')} />
      {error && <div className="mt-4"><FormError message={error} /></div>}
    </>
  )
}

/* ==================== Đăng nhập ==================== */
function LoginForm({ onViewChange, onSuccess }) {
  const { t: tr } = useTranslation()
  const toast = useToast()
  const [form, setForm] = useState({ id: '', password: '' })
  const [otp, setOtp] = useState(null) // khác null: máy chủ đang đòi mã xác thực 2 lớp
  const [touched, setTouched] = useState({})
  const { loading, error, setError, run } = useSubmit()

  const errors = { id: validateIdentifier(form.id), password: form.password ? '' : 'Vui lòng nhập mật khẩu' }
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setError('')
  }
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }))

  const submit = (e) => {
    e.preventDefault()
    setTouched({ id: true, password: true })
    if (errors.id || errors.password) return
    run(async () => {
      const { user, otpRequired } = await api('/auth/login', { method: 'POST', body: { identifier: form.id, password: form.password, ...(otp && { otp }) } })
      if (otpRequired) return setOtp('')
      onSuccess(user)
      toast(tr('Xin chào, {{name}}! 🎉', { name: user.name }))
    })
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormError message={error} />
      <TextField
        label={tr('Nhập email hoặc số điện thoại')}
        hint={tr('Dùng email hoặc số điện thoại bạn đã đăng ký với TicketNow.')}
        autoComplete="username"
        autoFocus
        value={form.id}
        onChange={set('id')}
        onBlur={blur('id')}
        error={touched.id && errors.id}
      />
      <TextField label={tr('Nhập mật khẩu')} type="password" autoComplete="current-password" value={form.password} onChange={set('password')} onBlur={blur('password')} error={touched.password && errors.password} />
      {otp !== null && <OtpField value={otp} onChange={(v) => { setOtp(v); setError('') }} />}
      <SubmitButton disabled={!form.id || !form.password || otp === ''} loading={loading}>
        {loading ? tr('Đang đăng nhập…') : tr('Tiếp tục')}
      </SubmitButton>

      <div className="space-y-1 pt-1 text-center text-sm">
        <button type="button" onClick={() => onViewChange('forgot')} className="font-semibold text-muted transition-colors hover:text-ink">
          {tr('Quên mật khẩu?')}
        </button>
        <p className="pt-2 text-muted">{tr('Chưa có tài khoản?')}</p>
        <button type="button" onClick={() => onViewChange('register')} className="font-bold text-ok underline-offset-4 hover:underline">
          {tr('Tạo tài khoản ngay')}
        </button>
      </div>

    </form>
  )
}

/* ==================== Đăng ký ==================== */
function RegisterForm({ onViewChange, onSuccess, onPolicy }) {
  const { t: tr } = useTranslation()
  const toast = useToast()
  const [form, setForm] = useState({ name: '', id: '', password: '', confirm: '' })
  const [touched, setTouched] = useState({})
  const [agree, setAgree] = useState(false)
  const [error, setError] = useState('')
  const [atCode, setAtCode] = useState(false) // đang ở bước nhập mã gửi tới email
  const email = form.id.trim().toLowerCase()
  const signup = useMoneyCode({
    key: email,
    send: (extra) => api('/auth/register', { method: 'POST', body: { name: form.name.trim(), identifier: email, password: form.password, ...extra } }),
    onSent: () => setAtCode(true),
    onDone: ({ user, mailed }) => {
      onSuccess(user, mailed)
      toast(tr('Tạo tài khoản thành công! Chào mừng bạn đến với TicketNow 🎟️'))
    },
    onError: (err) => {
      setAtCode(false)
      setError(err.message)
    },
  })

  const errors = {
    name: personError(form.name, 'Vui lòng nhập họ và tên'),
    id: validateNewEmail(form.id),
    password: validatePassword(form.password),
    confirm: form.confirm !== form.password ? 'Mật khẩu nhập lại không khớp' : '',
  }
  const canSubmit = form.name && form.id && form.password && form.confirm && agree
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setError('')
  }
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }))

  const submit = (e) => {
    e.preventDefault()
    setTouched({ name: true, id: true, password: true, confirm: true })
    if (Object.values(errors).some(Boolean)) return
    signup.request()
  }

  if (atCode) {
    return (
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (signup.ready && !signup.busy) signup.confirm()
        }}
      >
        <CodeStep {...signup.step} error={signup.step.error && tr(signup.step.error)} />
        <SubmitButton disabled={!signup.ready} loading={signup.busy}>
          {tr('Xác nhận và tạo tài khoản')}
        </SubmitButton>
        <button type="button" disabled={signup.busy} onClick={() => setAtCode(false)} className="mx-auto flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="size-4" /> {tr('Sửa thông tin đăng ký')}
        </button>
      </form>
    )
  }

  return (
    <WithGoogle onViewChange={onViewChange} onSuccess={onSuccess}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormError message={error} />
        <TextField label={tr('Họ và tên')} autoComplete="name" autoFocus maxLength={80} value={form.name} onChange={set('name')} onBlur={blur('name')} error={touched.name && errors.name} />
        <TextField
          label={tr('Email')}
          hint={tr('Chúng tôi sẽ gửi vé điện tử và mã xác nhận tới đây.')}
          inputMode="email"
          maxLength={254}
          autoComplete="username"
          value={form.id}
          onChange={set('id')}
          onBlur={blur('id')}
          error={touched.id && errors.id}
        />
        <TextField label={tr('Mật khẩu (tối thiểu 8 ký tự)')} type="password" autoComplete="new-password" value={form.password} onChange={set('password')} onBlur={blur('password')} error={touched.password && errors.password} />
        <PasswordStrength value={form.password} />
        <TextField label={tr('Nhập lại mật khẩu')} type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} onBlur={blur('confirm')} error={touched.confirm && errors.confirm} />

        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-ok" />
          <span className="text-muted">
            {tr('Tôi đồng ý với')} <button type="button" onClick={() => onPolicy('terms')} className="font-semibold text-ok underline-offset-2 hover:underline">{tr('Điều khoản sử dụng')}</button> {tr('và')}{' '}
            <button type="button" onClick={() => onPolicy('privacy')} className="font-semibold text-ok underline-offset-2 hover:underline">{tr('Chính sách bảo mật thông tin cá nhân')}</button>
          </span>
        </label>

        <SubmitButton disabled={!canSubmit} loading={signup.busy}>
          {signup.busy ? tr('Đang gửi mã…') : tr('Tạo tài khoản')}
        </SubmitButton>

        <p className="text-center text-sm text-muted">
          {tr('Đã có tài khoản?')}{' '}
          <button type="button" onClick={() => onViewChange('login')} className="font-bold text-ok underline-offset-4 hover:underline">
            {tr('Đăng nhập')}
          </button>
        </p>
      </form>
    </WithGoogle>
  )
}

/* ==================== Quên mật khẩu ==================== */
function ForgotForm({ onViewChange }) {
  const { t: tr } = useTranslation()
  const [id, setId] = useState('')
  const [touched, setTouched] = useState(false)
  const [sent, setSent] = useState(null) // { devResetUrl? }
  const { loading, error, setError, run } = useSubmit()
  const invalid = validateIdentifier(id)

  const submit = (e) => {
    e.preventDefault()
    setTouched(true)
    if (invalid) return
    run(async () => setSent(await api('/auth/forgot', { method: 'POST', body: { identifier: id } })))
  }

  if (sent) {
    return (
      <div className="animate-pop space-y-4 text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-full border border-line bg-ok text-bg">
          <MailCheck className="size-8" />
        </span>
        <h3 className="font-display text-2xl font-medium">{tr('Kiểm tra hộp thư')}</h3>
        <p className="text-sm text-muted">
          {tr('Nếu')} <b className="text-ink">{id.trim()}</b> {tr('đã đăng ký, liên kết đặt lại mật khẩu (hiệu lực 15 phút) đã được gửi tới đó.')}
        </p>
        <SpamHint />
        {sent.devResetUrl && (
          <div className="rounded-sm border border-dashed border-line bg-bg p-3 text-left text-xs">
            <p className="tabular-nums font-semibold text-danger">{tr('CHẾ ĐỘ PHÁT TRIỂN')}</p>
            <p className="mt-1 text-muted">{tr('Chưa kết nối dịch vụ gửi email, liên kết được hiển thị tại đây:')}</p>
            <a href={sent.devResetUrl} className="mt-1.5 block break-all font-semibold text-ok underline">
              {tr('Mở liên kết đặt lại mật khẩu →')}
            </a>
          </div>
        )}
        <SubmitButton type="button" onClick={() => onViewChange('login')}>
          {tr('Quay lại đăng nhập')}
        </SubmitButton>
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-muted">{tr('Nhập email hoặc số điện thoại đã đăng ký, chúng tôi sẽ gửi liên kết đặt lại mật khẩu.')}</p>
      <FormError message={error} />
      <TextField
        label={tr('Email hoặc số điện thoại')}
        autoComplete="username"
        autoFocus
        value={id}
        onChange={(e) => {
          setId(e.target.value)
          setError('')
        }}
        onBlur={() => setTouched(true)}
        error={touched && invalid}
      />
      <SubmitButton disabled={!id} loading={loading}>
        {loading ? tr('Đang gửi…') : tr('Gửi liên kết khôi phục')}
      </SubmitButton>
      <button type="button" onClick={() => onViewChange('login')} className="mx-auto flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> {tr('Quay lại đăng nhập')}
      </button>
    </form>
  )
}

/* ==================== Đặt mật khẩu mới (từ liên kết ?reset=) ==================== */
function ResetForm({ token, onViewChange, onSuccess }) {
  const { t: tr } = useTranslation()
  const toast = useToast()
  const [form, setForm] = useState({ password: '', confirm: '' })
  const [touched, setTouched] = useState(false)
  const { loading, error, setError, run } = useSubmit()
  const errors = {
    password: validatePassword(form.password),
    confirm: form.confirm !== form.password ? 'Mật khẩu nhập lại không khớp' : '',
  }

  const submit = (e) => {
    e.preventDefault()
    setTouched(true)
    if (errors.password || errors.confirm) return
    run(async () => {
      const { user } = await api('/auth/reset', { method: 'POST', body: { token, password: form.password } })
      if (!user) {
        toast(tr('Đã đổi mật khẩu. Hãy đăng nhập lại kèm mã xác thực'))
        return onViewChange('login')
      }
      onSuccess(user)
      toast(tr('Đã đổi mật khẩu và đăng nhập thành công'))
    })
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormError message={error} />
      <TextField label={tr('Mật khẩu mới')} type="password" autoComplete="new-password" autoFocus value={form.password} onChange={(e) => { setForm((f) => ({ ...f, password: e.target.value })); setError('') }} error={touched && errors.password} />
      <PasswordStrength value={form.password} />
      <TextField label={tr('Nhập lại mật khẩu mới')} type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))} error={touched && errors.confirm} />
      <SubmitButton disabled={!form.password || !form.confirm} loading={loading}>
        {loading ? tr('Đang lưu…') : tr('Lưu mật khẩu mới')}
      </SubmitButton>
      {error && (
        <button type="button" onClick={() => onViewChange('forgot')} className="mx-auto block text-sm font-bold text-ok hover:underline">
          {tr('Gửi lại liên kết mới')}
        </button>
      )}
    </form>
  )
}

/* ==================== Modal ==================== */
export default function AuthModal({ view, resetToken, onViewChange, onClose, onSuccess }) {
  const { t: tr } = useTranslation()
  const open = !!view
  const [policy, setPolicy] = useState(null) // 'terms' | 'privacy' | null
  useLockBodyScroll(open)
  useEscapeKey(onClose, open && !policy)
  if (!open) return null

  const { title, sub } = TITLES[view]
  const Form = { login: LoginForm, register: RegisterForm, forgot: ForgotForm, reset: ResetForm }[view]

  return (
    <div className="fixed inset-0 z-[65] flex items-end justify-center sm:items-center sm:p-4">
      <div onClick={onClose} className="absolute inset-0 bg-ink/60 backdrop-blur-[2px]" />

      <div
        // Bấm nút khi đang ở ô nhập: giữ con trỏ lại, nếu không dòng báo lỗi hiện ra đẩy nút đi chỗ khác và lần bấm bị trượt
        onMouseDown={(e) => e.target.closest('button') && e.preventDefault()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        className={cn(
          'relative flex max-h-[94dvh] w-full flex-col overflow-hidden border border-line bg-surface',
          'animate-pop rounded-t-sm sm:max-w-[440px] sm:rounded-sm',
        )}
      >
        <div className="relative shrink-0 overflow-hidden border-b border-line bg-ok px-6 pb-7 pt-8 text-bg">
          <TicketArt />
          <h2 id="auth-title" className="relative font-display text-[34px] font-medium leading-none tracking-tight">
            {tr(title)}
          </h2>
          <p className="relative mt-2 max-w-[60%] text-sm max-sm:max-w-[48%] text-bg/85">{tr(sub)}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Đóng')}
            className="press absolute right-3 top-3 grid size-9 place-items-center rounded-full border border-line bg-surface text-ink"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-6">
          {view === 'login' ? (
            <WithGoogle key={view} onViewChange={onViewChange} onSuccess={onSuccess}>
              <Form onViewChange={onViewChange} onSuccess={onSuccess} onPolicy={setPolicy} />
            </WithGoogle>
          ) : (
            <Form key={view} token={resetToken} onViewChange={onViewChange} onSuccess={onSuccess} onPolicy={setPolicy} />
          )}
          <p className="mt-6 text-xs leading-relaxed text-muted">
            {tr('Bằng việc tiếp tục, bạn đã đọc và đồng ý với')}{' '}
            <button type="button" onClick={() => setPolicy('terms')} className="font-semibold text-ok underline-offset-2 hover:underline">{tr('Điều khoản sử dụng')}</button> {tr('và')}{' '}
            <button type="button" onClick={() => setPolicy('privacy')} className="font-semibold text-ok underline-offset-2 hover:underline">{tr('Chính sách bảo mật thông tin cá nhân')}</button> {tr('của TicketNow.')}
          </p>
        </div>
      </div>
      <PolicyDialog id={policy} onClose={() => setPolicy(null)} />
    </div>
  )
}
