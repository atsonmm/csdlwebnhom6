import { useCallback, useEffect, useRef } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Button from '@/components/common/Button'
import { ErrorBox } from '@/pages/Organizer/create/ui'
import { Steps, Summary } from './MoneyCode'

/**
 * Bước đang làm nằm trên địa chỉ (?buoc=2, 3) nên nút Quay lại của trình duyệt lùi đúng một bước.
 * max = bước xa nhất dữ liệu cho phép (0, 1, 2): chưa nhập xong hay chưa có mã thì không nhảy tới được.
 */
export function useFlowStep(max) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const put = useCallback(
    (step, options) =>
      setParams((p) => {
        const next = new URLSearchParams(p)
        if (step) next.set('buoc', String(step + 1))
        else next.delete('buoc')
        return next
      }, options),
    [setParams],
  )
  const reset = useCallback(() => put(0, { replace: true }), [put])
  // tải lại trang giữa chừng: dữ liệu đã nhập không còn → về bước đầu
  useEffect(() => {
    if (params.has('buoc')) reset()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const asked = Math.max(0, Math.min(3, Number(params.get('buoc')) || 1) - 1)
  return { at: Math.min(asked, max), go: put, back: () => navigate(-1), reset }
}

/** Khung một trang thao tác tiền: bên trái là bước đang làm, bên phải là tóm tắt luôn hiện (điện thoại: nằm dưới) */
export function MoneyFlow({ label, exit, steps, at, title, intro, error, aside, busy, onSubmit, onBack, submit, submitDisabled, children }) {
  const { t } = useTranslation()
  const heading = useRef(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo(0, 0)
    if (!document.activeElement?.matches('form input')) heading.current?.focus({ preventScroll: true })
  }, [at])
  const send = (e) => {
    e.preventDefault()
    if (!busy && !submitDisabled) onSubmit()
  }
  return (
    <div className="space-y-5">
      <ExitLink {...exit} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,640px)_minmax(300px,380px)]">
        <form aria-label={label} onSubmit={send} noValidate className="min-w-0 rounded-sm border border-line bg-surface">
          <div className="px-5 pt-5 sm:px-8 sm:pt-6">
            <Steps labels={steps} at={at} />
          </div>
          <div className="space-y-6 px-5 py-6 sm:px-8 sm:py-8">
            <div>
              <h2 ref={heading} tabIndex={-1} className="font-display text-2xl font-medium outline-none sm:text-3xl">
                {title}
              </h2>
              {intro && <p className="mt-1.5 max-w-[60ch] text-sm text-muted">{intro}</p>}
            </div>
            <ErrorBox message={error} />
            {children}
          </div>
          <div className="flex flex-col-reverse gap-3 border-t border-line px-5 py-5 sm:flex-row sm:justify-between sm:px-8">
            <Button variant="light" size="lg" disabled={busy} onClick={onBack}>
              {at ? t('Quay lại') : t('Huỷ')}
            </Button>
            <Button type="submit" variant="accent" size="lg" className="sm:min-w-56" disabled={busy || submitDisabled}>
              {submit}
            </Button>
          </div>
        </form>
        <aside aria-label={t('Tóm tắt')} className="space-y-6 xl:sticky xl:top-8">
          {aside}
        </aside>
      </div>
    </div>
  )
}

export function ExitLink({ to, onClick, label }) {
  const cls = 'inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted hover:text-ink'
  const inner = (
    <>
      <ArrowLeft className="size-4" aria-hidden /> {label}
    </>
  )
  return to ? (
    <Link to={to} className={cls}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  )
}

export function AsideBlock({ title, rows, children }) {
  return (
    <section>
      <h3 className="mb-2.5 font-sans text-sm font-bold tracking-normal">{title}</h3>
      {rows && <Summary rows={rows} />}
      {children}
    </section>
  )
}

/** Màn kết quả sau khi máy chủ đã nhận: rows = bảng tóm tắt, next = các bước tiếp theo, actions = nút */
export function MoneyResult({ title, amount, rows, next, actions }) {
  const { t } = useTranslation()
  const heading = useRef(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [])
  return (
    <section aria-label={title} className="max-w-[640px] rounded-sm border border-line bg-surface">
      <div className="space-y-6 px-5 py-8 sm:px-8">
        <div>
          <span className="grid size-12 place-items-center rounded-full bg-ok text-bg">
            <Check className="size-6" aria-hidden />
          </span>
          <h2 ref={heading} tabIndex={-1} role="status" className="mt-4 font-display text-3xl font-medium outline-none">
            {title}
          </h2>
          {amount && <p className="mt-1 font-display text-4xl font-medium tabular-nums">{amount}</p>}
        </div>
        <Summary rows={rows} />
        {next && (
          <div>
            <h3 className="font-sans text-sm font-bold tracking-normal">{t('Tiếp theo')}</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm">
              {next.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-3 border-t border-line px-5 py-5 sm:flex-row sm:px-8">{actions}</div>
    </section>
  )
}
