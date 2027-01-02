import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronDown, Clock3, PencilLine, RotateCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '@/services/api'
import { useAuth } from '@/context/AuthProvider'
import { useDraftState } from '@/hooks/useDraftState'
import { useProvinces } from '@/hooks/useLocations'
import { FEE_RATE } from '@/utils/dashboard'
import { cn } from '@/utils/utils'
import { FullLoader } from '@/components/layout/Access'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { ErrorBox } from '../create/ui'
import ApplicationSummary from './ApplicationSummary'
import { StepBank, StepContact, StepOrg } from './SignupSteps'
import { STEPS, TERMS_PATH, emptyForm, stepOfError, toBody, validateStep } from './form'

const PROCESS = [
  ['Gửi hồ sơ', 'Điền bốn phần, mất khoảng năm phút.'],
  ['Sàn xét duyệt', 'Kết quả gửi qua email. Hồ sơ thiếu sẽ được ghi rõ cần sửa gì.'],
  ['Tạo sự kiện', 'Đặt lịch diễn, sơ đồ chỗ ngồi và giá vé.'],
  ['Bán và soát vé', 'Theo dõi doanh thu, quét mã QR tại cổng.'],
]
const FAQ = [
  ['Đăng ký có mất phí không?', `Không. TicketNow chỉ thu ${FEE_RATE}% trên mỗi vé bán được.`],
  ['Khi nào tôi nhận được tiền?', 'Sau khi sự kiện diễn xong, bạn gửi yêu cầu rút tiền trong Kênh Ban tổ chức. Sàn chuyển vào tài khoản bạn khai ở bước 3.'],
  ['Hồ sơ bị trả lại thì sao?', 'Bạn thấy lý do ngay tại trang này, sửa đúng phần đó rồi gửi lại. Không phải điền lại từ đầu.'],
  ['Có cần gửi ảnh giấy tờ không?', 'Không. Sàn chỉ đối chiếu thông tin bạn khai và gọi điện khi cần xác minh.'],
]

function Shell({ user, children }) {
  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link to="/" className="font-display text-2xl font-medium tracking-tight">
            Ticket<span className="text-accent">Now</span>
          </Link>
          <p className="min-w-0 truncate text-sm text-muted">
            <span className="hidden sm:inline">Tài khoản: </span>
            <b className="font-semibold text-ink">{user.email || user.phone}</b>
          </p>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">{children}</main>
    </div>
  )
}

function Guide() {
  return (
    <aside className="space-y-9 lg:sticky lg:top-8">
      <section>
        <h2 className="font-sans text-sm font-bold tracking-normal">Quy trình hợp tác</h2>
        <ol className="mt-4">
          {PROCESS.map(([title, note], i) => (
            <li key={title} className="relative flex gap-4 pb-5 last:pb-0">
              {i < PROCESS.length - 1 && <span aria-hidden className="absolute top-7 bottom-0 left-3.5 w-px bg-line" />}
              <span className="grid size-7 shrink-0 place-items-center rounded-full border border-line bg-surface text-xs font-bold tabular-nums">{i + 1}</span>
              <div>
                <p className="text-sm font-semibold">{title}</p>
                <p className="mt-0.5 text-sm text-muted">{note}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="border-y border-line py-5">
        <p className="font-display text-4xl font-medium text-accent tabular-nums">{FEE_RATE}%</p>
        <p className="mt-1 text-sm text-muted">phí sàn trên mỗi vé bán ra. Không phí đăng ký, không phí hằng tháng.</p>
      </section>
      <section>
        <h2 className="font-sans text-sm font-bold tracking-normal">Câu hỏi thường gặp</h2>
        <div className="mt-2 divide-y divide-line">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group">
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-2.5 text-sm font-semibold hover:text-accent">
                {q}
                <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" />
              </summary>
              <p className="pb-4 text-sm text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </aside>
  )
}

function Progress({ step, maxSeen, onPick }) {
  return (
    <ol aria-label="Các bước đăng ký" className="grid grid-cols-4 border-b border-line">
      {STEPS.map((label, i) => {
        const active = i === step
        const done = i < maxSeen && !active
        return (
          <li key={label}>
            <button
              type="button"
              disabled={i > maxSeen}
              aria-current={active ? 'step' : undefined}
              onClick={() => onPick(i)}
              className={cn(
                '-mb-px flex w-full flex-col items-center gap-1.5 border-b-2 px-1 py-3.5 text-xs font-semibold transition sm:flex-row sm:justify-center sm:gap-2.5 sm:text-sm',
                active ? 'border-accent text-ink' : 'border-transparent text-muted enabled:hover:text-ink',
              )}
            >
              <span className={cn('grid size-6 shrink-0 place-items-center rounded-full text-xs tabular-nums', active ? 'bg-accent text-white' : done ? 'bg-ok text-white' : 'border border-line')}>
                {done ? <Check className="size-3.5" strokeWidth={3} aria-label="đã xong" /> : i + 1}
              </span>
              {label}
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * rejected: hồ sơ bị trả, điền sẵn để gửi lại. editing: hồ sơ đang chờ duyệt, sửa tại chỗ từ bước startAt
 * (không lưu nháp: bản đúng đang ở máy chủ); onStale: sàn vừa xử lý xong trong lúc đang sửa.
 */
function SignupForm({ user, rejected, editing, startAt = 0, onSent, onCancel, onStale }) {
  const old = editing || rejected
  const draft = useDraftState(editing ? null : `org-signup-${user.id}`, () => ({ step: startAt, maxSeen: old ? STEPS.length - 1 : 0, d: emptyForm(user, old) }))
  const { step, maxSeen, d } = draft.value
  const { provinces } = useProvinces()
  const [errors, setErrors] = useState({})
  const [agree, setAgree] = useState(false)
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)
  const panel = useRef(null)

  const set = (patch) => {
    draft.set((w) => ({ ...w, d: { ...w.d, ...patch } }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch) && !(patch.payout && k in patch.payout && patch.payout[k] !== d.payout[k]))))
  }
  const show = (i, errs = {}) => {
    draft.set((w) => ({ ...w, step: i, maxSeen: Math.max(w.maxSeen, i) }))
    setErrors(errs)
  }
  // Có lỗi → đưa con trỏ tới ô sai đầu tiên
  useEffect(() => {
    if (Object.keys(errors).length) panel.current?.querySelector('[aria-invalid="true"]')?.focus()
  }, [errors])

  const go = (i) => {
    setServerError('')
    if (i > step) {
      const errs = validateStep(step, d)
      if (Object.keys(errs).length) return setErrors(errs)
    }
    show(i)
    panel.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }

  const submit = async () => {
    setServerError('')
    for (let i = 0; i < 3; i += 1) {
      const errs = validateStep(i, d)
      if (Object.keys(errs).length) return show(i, errs)
    }
    setBusy(true)
    try {
      const { application } = await api(editing ? '/organizer/application' : '/organizer/register', { method: editing ? 'PUT' : 'POST', body: toBody(d, agree) })
      draft.clear()
      onSent(application)
    } catch (err) {
      if (editing && err.status === 409) return onStale(err.message)
      setServerError(err.message)
      show(stepOfError(err.message))
      setBusy(false)
    }
  }

  const last = step === STEPS.length - 1
  const Step = [StepOrg, StepContact, StepBank][step]
  return (
    <form
      ref={panel}
      noValidate
      aria-label={editing ? 'Chỉnh sửa hồ sơ Ban tổ chức' : 'Hồ sơ đăng ký Ban tổ chức'}
      onSubmit={(e) => {
        e.preventDefault()
        if (!last) go(step + 1)
        else if (agree && !busy) submit()
      }}
      className="scroll-mt-4 rounded-sm border border-line bg-surface"
    >
      <Progress step={step} maxSeen={maxSeen} onPick={go} />
      <div className="space-y-5 p-5 sm:p-8">
        {draft.restored && (
          <p className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-bg px-3 py-2 text-sm">
            Đã khôi phục phần bạn đang điền dở.
            <button type="button" onClick={() => { draft.reset({ step: 0, maxSeen: 0, d: emptyForm(user, rejected) }); setErrors({}) }} className="font-semibold underline underline-offset-4 hover:text-danger">
              Điền lại từ đầu
            </button>
          </p>
        )}
        <ErrorBox message={serverError} />
        {Step ? (
          <Step d={d} set={set} errors={errors} />
        ) : (
          <>
            <ApplicationSummary a={d} provinceName={provinces?.find((p) => p.code === d.provinceCode)?.name} onEdit={go} />
            <label className="flex items-start gap-3 border-t border-line pt-5 text-sm">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-accent" />
              <span>
                Tôi xác nhận thông tin trên là đúng, đồng ý với{' '}
                <Link to={TERMS_PATH} target="_blank" className="font-semibold text-accent underline underline-offset-4">
                  Điều khoản dành cho Ban tổ chức
                </Link>{' '}
                và phí sàn {FEE_RATE}% trên mỗi vé bán ra.
              </span>
            </label>
          </>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-4 sm:px-8">
        {step > 0 ? (
          <Button variant="light" onClick={() => go(step - 1)}>
            <ArrowLeft className="size-4" /> Quay lại
          </Button>
        ) : editing ? (
          <Button variant="light" onClick={onCancel}>
            Huỷ
          </Button>
        ) : (
          <span className="text-xs text-muted">Phần đã điền được giữ lại trên máy này.</span>
        )}
        <Button type="submit" variant="accent" disabled={last && (!agree || busy)}>
          {last ? (editing ? (busy ? 'Đang lưu…' : 'Lưu thay đổi') : busy ? 'Đang gửi…' : 'Gửi hồ sơ') : <>Tiếp tục <ArrowRight className="size-4" /></>}
        </Button>
      </div>
    </form>
  )
}

function Waiting({ a, onCheck, onEdit }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-accent/10 text-accent">
          <Clock3 className="size-6" />
        </span>
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">Hồ sơ đang chờ duyệt</h1>
          <p className="mt-2 text-muted">
            TicketNow đã nhận hồ sơ <b className="font-semibold text-ink">{a.code}</b> lúc {new Date(a.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}. Kết quả sẽ hiện tại trang này và gửi qua email.
          </p>
          <p className="mt-1 text-muted">
            {a.editedAt ? `Bạn đã sửa lần cuối lúc ${new Date(a.editedAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}. ` : ''}Bạn vẫn sửa được cho tới khi hồ sơ được xử lý.
          </p>
        </div>
      </div>
      <div className="mt-7 flex flex-wrap gap-3">
        <Button
          variant="accent"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            await onCheck()
            setBusy(false)
          }}
        >
          <RotateCw className={cn('size-4', busy && 'animate-spin')} /> Kiểm tra kết quả
        </Button>
        <Button variant="light" onClick={() => onEdit(0)}>
          <PencilLine className="size-4" /> Chỉnh sửa hồ sơ
        </Button>
        <Button as={Link} to="/" variant="light">
          Về trang chủ
        </Button>
      </div>
      <section aria-label="Hồ sơ đã gửi" className="mt-9 rounded-sm border border-line bg-surface p-5 sm:p-8">
        <ApplicationSummary a={a} onEdit={onEdit} />
      </section>
    </div>
  )
}

/** Trang /ban-to-chuc của tài khoản chưa là Ban tổ chức: gửi hồ sơ → chờ Admin duyệt → vào Kênh Ban tổ chức */
export default function OrganizerSignup() {
  const { user, updateUser } = useAuth()
  const toast = useToast()
  const [app, setApp] = useState(undefined) // undefined: đang tải · null: chưa gửi
  const [error, setError] = useState('')
  const [editAt, setEditAt] = useState(null) // đang sửa hồ sơ chờ duyệt, bắt đầu từ bước nào

  const load = useCallback(async () => {
    setError('')
    try {
      const { application } = await api('/organizer/application')
      if (application?.status === 'approved') {
        const { user: u } = await api('/auth/me')
        if (u?.role === 'organizer') {
          toast('Hồ sơ đã được duyệt. Chào mừng bạn đến với Kênh Ban tổ chức!')
          return updateUser(u)
        }
      }
      setApp(application)
      return application
    } catch (err) {
      setError(err.message)
      return undefined
    }
  }, [toast, updateUser])
  useEffect(() => {
    load()
  }, [load])

  if (app === undefined && !error) return <FullLoader />
  if (app === undefined)
    return (
      <Shell user={user}>
        <div className="max-w-md space-y-4">
          <ErrorBox message={error} />
          <Button variant="light" onClick={load}>
            Thử lại
          </Button>
        </div>
      </Shell>
    )
  const top = () => window.scrollTo?.(0, 0)
  if (app?.status === 'pending' && editAt !== null)
    return (
      <Shell user={user}>
        <div className="mx-auto max-w-3xl">
          <h1 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">Chỉnh sửa hồ sơ {app.code}</h1>
          <p className="mt-2 mb-7 text-muted">Hồ sơ giữ nguyên thứ tự chờ duyệt. Thay đổi chỉ có hiệu lực khi bạn bấm Lưu thay đổi ở bước cuối.</p>
          <SignupForm
            user={user}
            editing={app}
            startAt={editAt}
            onCancel={() => {
              setEditAt(null)
              top()
            }}
            onSent={(a) => {
              setApp(a)
              setEditAt(null)
              toast('Đã lưu thay đổi hồ sơ')
              top()
            }}
            onStale={(message) => {
              toast(message)
              setEditAt(null)
              load()
            }}
          />
        </div>
      </Shell>
    )
  if (app?.status === 'pending')
    return (
      <Shell user={user}>
        <ErrorBox message={error} />
        <Waiting
          a={app}
          onEdit={(i) => {
            setEditAt(i)
            top()
          }}
          onCheck={async () => {
            const next = await load()
            if (next?.status === 'pending') toast('Hồ sơ vẫn đang chờ duyệt')
          }}
        />
      </Shell>
    )

  const rejected = app?.status === 'rejected' ? app : null
  return (
    <Shell user={user}>
      <div className="max-w-3xl">
        <h1 className="font-display text-4xl font-medium leading-[1.08] tracking-tight sm:text-5xl">{rejected ? 'Hồ sơ cần bổ sung' : 'Đăng ký Ban tổ chức'}</h1>
        {!rejected && <p className="mt-3 text-base text-muted">Bán vé sự kiện của bạn trên TicketNow. Gửi hồ sơ một lần, dùng cho mọi sự kiện về sau.</p>}
      </div>
      {rejected && (
        <div role="alert" className="mt-5 max-w-3xl rounded-sm border border-danger bg-danger/10 px-4 py-3.5 text-sm">
          <p className="font-semibold text-danger">Lý do: {rejected.rejectReason}</p>
          <p className="mt-1">Thông tin cũ đã được điền sẵn. Bạn chỉ cần sửa phần được nhắc rồi gửi lại.</p>
        </div>
      )}
      <div className="mt-8 grid gap-10 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start lg:gap-14">
        <div className="order-2 lg:order-1">
          <Guide />
        </div>
        <div className="order-1 min-w-0 lg:order-2">
          <SignupForm key={rejected?.id ?? 'new'} user={user} rejected={rejected} onSent={(a) => { setApp(a); top() }} />
        </div>
      </div>
    </Shell>
  )
}
