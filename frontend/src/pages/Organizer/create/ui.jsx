/* Ô nhập dùng chung của wizard (phong cách TicketNow: viền đen, bóng cứng khi focus) */
import { AlertCircle } from 'lucide-react'
import { cn } from '@/utils/utils'

export const inputCls =
  'h-11 w-full rounded-sm border border-line bg-white px-3.5 text-sm outline-none transition focus:border-accent disabled:bg-bg disabled:text-ink/60'

export function Field({ label, hint, error, required, className, children }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 block text-sm font-bold">
        {required && <span className="text-danger">* </span>}
        {label}
      </span>
      {children}
      {error ? (
        <span data-error className="mt-1 block text-xs font-semibold text-danger">{error}</span>
      ) : (
        hint && <span className="mt-1 block text-xs text-muted">{hint}</span>
      )}
    </label>
  )
}

/** Nút mở ô nhập của phần đã có sẵn trong hồ sơ (thông tin ban tổ chức, tài khoản nhận tiền) */
export function EditSaved({ label, onClick }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="min-h-11 px-1 text-sm font-semibold text-accent underline underline-offset-4 md:min-h-0">
      Sửa
    </button>
  )
}

export function ErrorBox({ message }) {
  if (!message) return null
  return (
    <p role="alert" className="flex animate-pop items-start gap-2 rounded-sm border border-danger bg-danger/10 px-3 py-2.5 text-sm font-medium text-danger">
      <AlertCircle className="mt-0.5 size-4 shrink-0" /> {message}
    </p>
  )
}

/** Khối nội dung của một bước: tiêu đề kiểu nhãn mono + panel giấy */
export function Card({ title, aside, children, className }) {
  return (
    <section className={cn('rounded-sm border border-line bg-surface p-5 sm:p-7', className)}>
      {(title || aside) && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="font-display text-2xl font-medium tracking-tight">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  )
}
