import { useId, useState } from 'react'
import { Check, Circle, Eye, EyeOff, Info, Loader2 } from 'lucide-react'
import { cn } from '@/utils/utils'
import { useTranslation } from 'react-i18next'
import { isEmail } from '@/utils/validators'

/* ---------- Kiểm tra dữ liệu ---------- */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_RE = /^(0|\+84)(3|5|7|8|9)\d{8}$/

export const validateIdentifier = (v) => {
  const s = v.trim().replace(/\s/g, '')
  if (!s) return 'Vui lòng nhập email hoặc số điện thoại'
  if (/^[+\d]+$/.test(s)) return PHONE_RE.test(s) ? '' : 'Số điện thoại không hợp lệ (VD: 0912345678)'
  return EMAIL_RE.test(s) ? '' : 'Email không hợp lệ'
}

/** Email khi đăng ký: chặt hơn lúc đăng nhập, và không nhận số điện thoại */
export const validateNewEmail = (v) => {
  const s = v.trim()
  if (!s) return 'Vui lòng nhập email'
  return isEmail(s) ? '' : 'Email không hợp lệ'
}

export const validatePassword = (v) => {
  if (!v) return 'Vui lòng nhập mật khẩu'
  if (v.length < 8) return 'Mật khẩu tối thiểu 8 ký tự'
  return ''
}

/** Quy tắc khi đổi mật khẩu — cùng quy tắc với check_new_password ở backend/app/utils/validators.py */
export const PASSWORD_RULES = [
  { label: 'Ít nhất 8 ký tự', ok: (v) => v.length >= 8 },
  { label: 'Có ít nhất 1 chữ in hoa (A–Z)', ok: (v) => /\p{Lu}/u.test(v) },
  { label: 'Có ít nhất 1 chữ số (0–9)', ok: (v) => /[0-9]/.test(v) },
  { label: 'Có ít nhất 1 ký tự đặc biệt (VD: ! @ # $ %)', ok: (v) => /[^\p{L}\p{N}\s]/u.test(v) },
]
export const meetsPasswordRules = (v) => PASSWORD_RULES.every((r) => r.ok(v))

/** 0–4 điểm độ mạnh mật khẩu */
export const passwordScore = (v) =>
  [v.length >= 8, /[A-Z]/.test(v) && /[a-z]/.test(v), /\d/.test(v), /[^A-Za-z0-9]/.test(v)].filter(Boolean).length

/* ---------- Ô nhập ---------- */
/** showLabel: nhãn nằm trên ô (vẫn thấy sau khi đã điền); mặc định nhãn chỉ là chữ gợi ý trong ô */
export function TextField({ label, showLabel = false, error, hint, type = 'text', className, ...props }) {
  const { t } = useTranslation()
  label = label && t(label)
  hint = hint && t(hint)
  error = error && t(error)
  const id = useId()
  const [show, setShow] = useState(false)
  const isPassword = type === 'password'

  return (
    <div className={className}>
      {showLabel && <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>}
      <div className="relative">
        <input
          id={id}
          type={isPassword && show ? 'text' : type}
          aria-label={showLabel ? undefined : label}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          maxLength={isPassword ? undefined : type === 'tel' ? 20 : 254}
          placeholder={showLabel ? undefined : label}
          className={cn(
            'h-12 w-full rounded-sm border bg-white px-4 pr-11 text-[15px] text-ink outline-none transition focus:border-accent',
            'placeholder:text-muted/70 disabled:cursor-not-allowed disabled:border-line disabled:bg-ink/5 disabled:text-muted',
            error ? 'border-danger focus:border-danger' : 'border-line hover:border-ink focus:border-accent',
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? t('Ẩn mật khẩu') : t('Hiện mật khẩu')}
            className="absolute right-0 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-sm text-muted transition-colors hover:bg-ink/5 hover:text-ink"
          >
            {show ? <Eye className="size-5" /> : <EyeOff className="size-5" />}
          </button>
        )}
        {hint && !isPassword && (
          <span className="group absolute right-2 top-1/2 -translate-y-1/2">
            <span tabIndex={0} aria-label={hint} className="grid size-8 place-items-center rounded-sm text-muted outline-none hover:text-ink focus-visible:text-ink">
              <Info className="size-5" />
            </span>
            <span
              role="tooltip"
              className="pointer-events-none absolute bottom-full right-0 z-10 mb-2 w-56 rounded-sm border border-line bg-ink px-3 py-2 text-xs text-bg opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
            >
              {hint}
            </span>
          </span>
        )}
      </div>
      {error && (
        <p id={`${id}-err`} className="mt-1.5 animate-pop text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/* ---------- Thanh độ mạnh mật khẩu ---------- */
const STRENGTH = [
  { label: 'Rất yếu', color: 'bg-danger' },
  { label: 'Yếu', color: 'bg-danger' },
  { label: 'Trung bình', color: 'bg-accent' },
  { label: 'Khá mạnh', color: 'bg-ok' },
  { label: 'Mạnh', color: 'bg-ok' },
]
export function PasswordStrength({ value }) {
  const { t } = useTranslation()
  if (!value) return null
  const score = passwordScore(value)
  return (
    <div className="-mt-1.5 flex items-center gap-2">
      <div className="flex flex-1 gap-1">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cn('h-1.5 flex-1 rounded-full transition-colors', i <= score ? STRENGTH[score].color : 'bg-ink/10')} />
        ))}
      </div>
      <span className="w-20 text-right tabular-nums text-[11px] font-semibold uppercase text-muted">{t(STRENGTH[score].label)}</span>
    </div>
  )
}

/* ---------- Danh sách quy tắc mật khẩu, tự đánh dấu khi đang gõ ---------- */
export function PasswordRules({ value }) {
  const { t } = useTranslation()
  return (
    <ul aria-label={t('Yêu cầu mật khẩu mới')} className="space-y-1 text-xs">
      {PASSWORD_RULES.map(({ label, ok }) => {
        const done = ok(value)
        const Icon = done ? Check : Circle
        return (
          <li key={label} className={cn('flex items-center gap-2', done ? 'font-semibold text-ok' : 'text-muted')}>
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            {t(label)}
            {done && <span className="sr-only">({t('đã đạt')})</span>}
          </li>
        )
      })}
    </ul>
  )
}

/* ---------- Nút submit ---------- */
export function SubmitButton({ disabled, loading, type = 'submit', children, ...props }) {
  return (
    <button
      type={type}
      {...props}
      disabled={disabled || loading}
      className={cn(
        'flex h-12 w-full items-center justify-center gap-2 rounded-sm border text-base font-bold transition',
        disabled || loading
          ? 'cursor-not-allowed border-transparent bg-ink/10 text-ink/40'
          : 'press border-line bg-accent text-white',
      )}
    >
      {loading && <Loader2 className="size-5 animate-spin" />}
      {children}
    </button>
  )
}
