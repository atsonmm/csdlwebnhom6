import { useMemo, useState } from 'react'
import { AlertCircle, Ban, Check, ChevronDown, ExternalLink, Pencil } from 'lucide-react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { categories } from '@/constants/navigation'
import { api } from '@/services/api'
import { cn } from '@/utils/utils'
import { FEE_RATE, FILTERS, STATUS, countByFilter, filterEvents, normalizeLoc, stamp } from '@/utils/dashboard'
import { forgetEventDetail, useEventDetail } from '@/hooks/useEventDetail'
import { useOrganizerData } from '@/hooks/useOrganizerData'
import { useAuth } from '@/context/AuthProvider'
import { AccountRow, FullLoader, SignInScreen } from '@/components/layout/Access'
import DashboardShell from '@/components/layout/DashboardShell'
import CancelEventDialog from '@/pages/Organizer/components/CancelEventDialog'
import GateView from '@/pages/Organizer/components/GateView'
import OrdersView from '@/pages/Organizer/components/OrdersView'
import QueueLimit from '@/pages/Organizer/components/QueueLimit'
import ReportsView from '@/pages/Organizer/components/ReportsView'
import EventWizard from '@/pages/Organizer/create/EventWizard'
import { removeDraft } from '@/hooks/useDraftState'
import WithdrawalsView, { MIN_WITHDRAW, WithdrawDialog, useWithdrawals } from '@/pages/Organizer/components/WithdrawalsView'
import { BarChart, Panel, Progress, StatCard, Stamp, Toggle } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'

const NAV = [
  { id: 'ledger', label: 'Sổ cái hôm nay' },
  { id: 'create', label: 'Tạo sự kiện mới' },
  { id: 'events', label: 'Sự kiện của tôi' },
  { id: 'orders', label: 'Hoá đơn & đơn hàng' },
  { id: 'reports', label: 'Báo cáo doanh thu' },
  { id: 'gate', label: 'Soát vé tại cổng' },
  { id: 'withdrawals', label: 'Rút tiền' },
]

/** Các mục mở thành trang riêng trong bảng điều khiển (mục còn lại cuộn / báo sắp có) */
const VIEWS = ['ledger', 'create', 'orders', 'reports', 'gate', 'withdrawals']
const VIEW_TITLE = { create: 'In một xấp vé mới.', orders: 'Hoá đơn & đơn hàng', reports: 'Báo cáo doanh thu', gate: 'Soát vé tại cổng', edit: 'Sửa sự kiện', withdrawals: 'Rút tiền về ngân hàng' }

const money = (n) => Math.round(n).toLocaleString('vi-VN')
const compact = (n) => (n >= 1e9 ? `${(n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ` : n >= 1e6 ? `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr` : `${money(n)} ₫`)
const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút` : m < 1440 ? `${Math.floor(m / 60)} giờ` : `${Math.floor(m / 1440)} ngày`
}
const greeting = () => {
  const h = new Date().getHours()
  return h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'
}

const inputCls = 'h-11 w-full rounded-sm border border-line bg-white px-3.5 text-sm outline-none transition focus:border-accent'

function Field({ label, hint, className, children }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 block text-sm font-bold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

function ErrorBox({ message }) {
  if (!message) return null
  return (
    <p role="alert" className="flex animate-pop items-start gap-2 rounded-sm border border-danger bg-danger/10 px-3 py-2.5 text-sm font-medium text-danger">
      <AlertCircle className="mt-0.5 size-4 shrink-0" /> {message}
    </p>
  )
}

/* ==================== Đăng ký làm Ban tổ chức ==================== */
function OrganizerSignup() {
  const { user, login } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ orgName: '', phone: user.phone || '', description: '' })
  const [agree, setAgree] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const { user: u } = await api('/organizer/register', { method: 'POST', body: form })
      login(u)
      toast('Chào mừng Ban tổ chức mới! Giờ bạn có thể tạo sự kiện.')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh bg-bg px-4 py-10">
      <div className="mx-auto max-w-5xl">
        <Link to="/" className="font-display text-2xl font-medium tracking-tight">
          Ticket<span className="text-accent">Now</span>
        </Link>
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_440px] lg:items-start">
          <div>
            <span className="inline-block rounded-sm border border-accent px-3 py-1 text-xs font-semibold uppercase tracking-[0.1em] text-accent">Dành cho ban tổ chức</span>
            <h1 className="mt-4 font-display text-4xl font-medium leading-[1.05] tracking-tight sm:text-5xl">Mở quầy vé của riêng bạn trên TicketNow</h1>
            <ul className="mt-6 space-y-3 text-[15px]">
              {['Tạo sự kiện, đặt loại vé và giá trong vài phút', 'Sàn duyệt hồ sơ rồi đưa sự kiện lên trang chủ', 'Theo dõi doanh thu, hoá đơn và lấp đầy theo thời gian thực', 'Mỗi vé một mã check-in riêng, soát vé tại cổng'].map((t) => (
                <li key={t} className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-line bg-accent text-white">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm text-muted">Phí sàn {FEE_RATE}% trên mỗi vé bán ra. Không thu phí đăng ký.</p>
          </div>

          <form onSubmit={submit} className="space-y-4 rounded-sm border border-line bg-surface p-6 sm:p-7">
            <h2 className="font-display text-2xl font-medium">Đăng ký Ban tổ chức</h2>
            <p className="-mt-2 text-sm text-muted">
              Tài khoản: <b className="text-ink">{user.email || user.phone}</b>
            </p>
            <ErrorBox message={error} />
            <Field label="Tên đơn vị tổ chức">
              <input className={inputCls} value={form.orgName} onChange={set('orgName')} placeholder="VD: Công ty Sự kiện ABC" required />
            </Field>
            <Field label="Số điện thoại liên hệ">
              <input className={inputCls} type="tel" value={form.phone} onChange={set('phone')} placeholder="0912345678" required />
            </Field>
            <Field label="Giới thiệu ngắn (không bắt buộc)">
              <textarea className={cn(inputCls, 'h-24 py-2.5')} value={form.description} onChange={set('description')} placeholder="Các sự kiện bạn thường tổ chức…" />
            </Field>
            <label className="flex items-start gap-2.5 text-sm text-muted">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4 accent-ok" />
              Tôi đồng ý với Điều khoản dành cho Ban tổ chức và chính sách phí sàn.
            </label>
            <Button type="submit" variant="accent" size="lg" className="w-full" disabled={!agree || loading}>
              {loading ? 'Đang đăng ký…' : 'Trở thành Ban tổ chức'}
            </Button>
          </form>
        </div>
      </div>
    </div>
  )
}

/* ==================== Ngăn kéo sự kiện ==================== */
const fmtDateTime = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** "còn 3 ngày" / "còn 5 giờ" tới một mốc tương lai */
const until = (iso) => {
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return ''
  const h = Math.ceil(ms / 3600000)
  return h > 48 ? `còn ${Math.ceil(h / 24)} ngày` : `còn ${h} giờ`
}

function Timeline({ t }) {
  const steps = [
    { label: 'Gửi', at: t.createdAt },
    { label: 'Duyệt', at: t.reviewedAt },
    { label: 'Mở bán', at: t.saleOpensAt },
    { label: 'Diễn', at: t.startsAt },
  ]
  const next = steps.find((s) => s.at && new Date(s.at).getTime() > Date.now())
  return (
    <div>
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Mốc thời gian</p>
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        {steps.map((s, i) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className={cn('rounded-sm border px-2 py-0.5 font-semibold', s.at ? 'border-line' : 'border-dashed border-line text-muted')}>
              {s.label} {fmtDateTime(s.at)}
            </span>
            {i < steps.length - 1 && <span aria-hidden>→</span>}
          </li>
        ))}
      </ol>
      {next && <p className="mt-1.5 text-xs font-semibold text-danger">{next.label}: {until(next.at)}</p>}
    </div>
  )
}

const CANCELLABLE = ['pending', 'rejected', 'upcoming-sale', 'on-sale']

function DrawerDetail({ ev, onEdit, onCancel }) {
  const toast = useToast()
  // Dòng tóm tắt (làm mới mỗi 15 giây) đổi số bán / doanh thu → ngăn kéo tải lại số liệu mới
  const { detail, loading, error } = useEventDetail(ev.id, `${ev.sold}|${ev.revenue}`)
  const approved = ['on-sale', 'upcoming-sale', 'ended'].includes(ev.phase)
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/su-kien/${ev.slug}`)
    } catch {
      /* trình duyệt chặn clipboard — vẫn báo */
    }
    toast('Đã sao chép liên kết sự kiện')
  }

  return (
    <div id={`ngan-keo-${ev.id}`} role="region" aria-label={`Chi tiết ${ev.title}`} className="space-y-5 border-t border-dashed border-line bg-bg/60 p-5 sm:pl-[150px]">
      {loading && <p className="text-sm text-muted">Đang mở ngăn kéo…</p>}
      {error && <ErrorBox message={error} />}
      {detail && (
        <>
          <Timeline t={detail.timeline} />
          {ev.phase === 'cancelled' && (
            <p className="text-sm font-semibold text-danger">
              {ev.cancelledBy === 'admin' ? 'Sàn đã gỡ sự kiện' : 'Đã huỷ'} · Lý do: {ev.cancelReason}
            </p>
          )}
          {ev.phase === 'rejected' ? (
            <p className="text-sm font-semibold text-danger">Lý do trả lại: {ev.rejectReason}</p>
          ) : (
            <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Theo loại vé</p>
                <ul className="space-y-2.5">
                  {detail.tiers.map((t) => {
                    const pct = t.capacity ? Math.round((t.sold / t.capacity) * 100) : 0
                    return (
                      <li key={t.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 text-sm">
                        <span className="font-bold">{t.name}</span>
                        <span className="tabular-nums text-xs font-semibold">{money(t.revenue)} ₫</span>
                        <div className="col-span-2 flex items-center gap-3">
                          <Progress value={pct} className="flex-1" />
                          <span className="w-28 text-right tabular-nums text-xs text-muted">
                            {money(t.sold)}/{money(t.capacity)} · {money(t.price)} ₫
                          </span>
                        </div>
                      </li>
                    )
                  })}
                  {detail.money.discount > 0 && (
                    <li className="flex justify-between border-t border-dashed border-line pt-2 text-sm">
                      <span>Giảm giá</span>
                      <span className="tabular-nums text-xs font-semibold text-danger">−{money(detail.money.discount)} ₫</span>
                    </li>
                  )}
                </ul>
              </div>
              <dl className="space-y-1.5 rounded-sm border border-line bg-surface p-4 text-sm">
                <div className="flex justify-between"><dt>Doanh thu</dt><dd className="font-bold">{money(detail.money.revenue)} ₫</dd></div>
                <div className="flex justify-between text-muted"><dt>Phí sàn {FEE_RATE}%</dt><dd>−{money(detail.money.fee)} ₫</dd></div>
                <div className="flex justify-between border-t border-dashed border-line pt-1.5"><dt className="font-bold">Thực nhận</dt><dd className="text-lg text-ok font-semibold">{money(detail.money.net)} ₫</dd></div>
                <div className="flex justify-between text-xs text-muted"><dt>Số đơn</dt><dd>{detail.money.orders}</dd></div>
              </dl>
            </div>
          )}
          {ev.phase !== 'rejected' && ev.phase !== 'pending' && (
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Đơn gần đây</p>
              {detail.recentOrders.length ? (
                <ul className="divide-y divide-dashed divide-ink/30 text-sm">
                  {detail.recentOrders.map((o) => (
                    <li key={o.id} className="flex justify-between gap-3 py-1.5">
                      <span><b>{o.name}</b> · {o.items} · {ago(o.created_at)}</span>
                      <span className="tabular-nums text-xs font-semibold text-ok">+{money(o.total)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">{ev.phase === 'upcoming-sale' ? 'Chưa mở bán — đơn sẽ xuất hiện khi tới giờ mở bán.' : 'Chưa có đơn nào.'}</p>
              )}
            </div>
          )}
          {['on-sale', 'upcoming-sale'].includes(ev.phase) && <QueueLimit eventId={ev.id} />}
          <div className="flex flex-wrap gap-3">
            {approved && (
              <>
                <Button as={Link} to={`/su-kien/${ev.slug}`} variant="light" size="sm">
                  <ExternalLink className="size-4" /> Mở trang sự kiện
                </Button>
                <Button variant="light" size="sm" onClick={copyLink}>
                  Sao chép link
                </Button>
              </>
            )}
            {detail.editable && detail.editable.mode !== 'none' && (
              <Button variant="light" size="sm" onClick={() => onEdit(ev, detail)}>
                <Pencil className="size-4" /> Sửa sự kiện
              </Button>
            )}
            {CANCELLABLE.includes(ev.phase) && (
              <Button variant="dangerLight" size="sm" onClick={() => onCancel(ev, detail)}>
                <Ban className="size-4" /> Huỷ sự kiện
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function EventDrawer({ ev, open, onToggle, onEdit, onCancel }) {
  const d = new Date(`${ev.date}T00:00:00`)
  const st = STATUS[ev.phase] || STATUS.pending
  const pct = ev.capacity ? Math.round((ev.sold / ev.capacity) * 100) : 0
  const cat = categories.find((c) => c.id === ev.category)

  return (
    <li className="overflow-hidden rounded-sm border border-line bg-surface">
      <button type="button" aria-expanded={open} aria-controls={`ngan-keo-${ev.id}`} onClick={onToggle}
        className="grid w-full text-left transition-colors hover:bg-bg/50 sm:grid-cols-[130px_1fr]">
        <div className={cn('flex items-center justify-center gap-3 border-b border-dashed border-line py-3 sm:flex-col sm:gap-0 sm:border-b-0 sm:border-r', st.date)}>
          <span className="tabular-nums text-xs font-semibold">TH {d.getMonth() + 1}</span>
          <span className="font-display text-4xl font-medium leading-none sm:text-5xl">{String(d.getDate()).padStart(2, '0')}</span>
        </div>
        <div className="grid items-center gap-4 p-5 md:grid-cols-[1.4fr_1fr_auto] md:gap-8">
          <div className="min-w-0">
            <h3 className="flex items-center gap-1.5 text-lg font-medium">
              <span className="truncate">{ev.title}</span>
              <ChevronDown aria-hidden className={cn('size-4 shrink-0 transition-transform', open && '')} />
            </h3>
            <p className="text-sm text-muted">
              {cat?.label} · {ev.startTime} · {ev.city}
            </p>
            {ev.phase === 'rejected' && <p className="mt-1 text-xs font-semibold text-danger">Lý do: {ev.rejectReason}</p>}
          </div>
          <div>
            <div className="mb-1.5 flex justify-between tabular-nums text-xs font-semibold">
              <span>
                {money(ev.sold)}/{money(ev.capacity)}
              </span>
              <span>{pct}%</span>
            </div>
            <Progress value={pct} />
          </div>
          <div className="flex items-center justify-between gap-5 md:justify-end">
            <span className="font-display text-2xl font-medium">{compact(ev.revenue)}</span>
            <Stamp tone={st.tone}>{stamp(ev)}</Stamp>
          </div>
        </div>
      </button>
      {open && <DrawerDetail ev={ev} onEdit={onEdit} onCancel={onCancel} />}
    </li>
  )
}

/** Mở lại màn sửa sau khi tải lại trang: chỉ còn mã sự kiện trên địa chỉ → tải chi tiết rồi mới dựng wizard */
function EditLoader({ id, children }) {
  const { detail, error } = useEventDetail(id)
  if (id == null) return children(null) // đã có sẵn chi tiết (vừa bấm Sửa từ ngăn kéo)
  if (detail) return children(detail)
  return error ? <ErrorBox message={error} /> : <p className="text-sm text-muted">Đang tải…</p>
}

/* ==================== Bàn làm việc của Ban tổ chức ==================== */
function OrganizerDesk() {
  const toast = useToast()
  const [mode, setMode] = useState('rev')
  const wd = useWithdrawals()
  const [withdrawing, setWithdrawing] = useState(false)
  const [openId, setOpenId] = useState(null)
  const [editing, setEditing] = useState(null) // { ev, detail } đang sửa
  const [cancelling, setCancelling] = useState(null) // { ev, detail } đang mở hộp huỷ
  const [params, setParams] = useSearchParams()
  const { data, stats, error, reload } = useOrganizerData()
  const loc = normalizeLoc(params.get('loc'))
  // Mục đang xem nằm trên địa chỉ (?muc=…, sửa: thêm &id=…) → tải lại trang vẫn ở đúng mục, nút Back của trình duyệt đi lùi từng mục
  const editId = Number(params.get('id')) || null
  const muc = params.get('muc')
  const view = muc === 'edit' ? (editId ? 'edit' : 'ledger') : VIEWS.includes(muc) ? muc : 'ledger'
  const keepLoc = loc === 'tat-ca' ? {} : { loc }
  const setView = (v, id) => setParams(v === 'ledger' ? keepLoc : v === 'edit' ? { ...keepLoc, muc: v, id: String(id) } : { ...keepLoc, muc: v })
  const orgCode = data?.organizer?.code
  const editDraftKey = (id) => `event-edit:${orgCode}:${id}`

  const startEdit = (ev, detail) => {
    removeDraft(editDraftKey(ev.id), true) // bấm "Sửa" từ ngăn kéo = bắt đầu từ số liệu mới nhất
    setEditing({ ev, detail })
    setView('edit', ev.id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const afterCancel = (ev, r) => {
    setCancelling(null)
    forgetEventDetail(ev.id)
    toast(r.deleted ? `Đã xoá sự kiện “${ev.title}”` : `Đã huỷ sự kiện và hoàn tiền ${r.refundedOrders} đơn`)
    reload()
  }

  const onNav = (id) => {
    if (VIEWS.includes(id)) return setView(id)
    if (id === 'events') {
      setView('ledger')
      return setTimeout(() => document.getElementById('ngan-keo')?.scrollIntoView({ behavior: 'smooth' }), 50)
    }
    toast(`“${NAV.find((n) => n.id === id).label}” sẽ có ở bước tiếp theo`)
  }

  const events = useMemo(() => data?.events || [], [data])
  const shown = useMemo(() => filterEvents(events, loc), [events, loc])
  const counts = useMemo(() => countByFilter(events), [events])
  const visibleOpenId = shown.some((e) => e.id === openId) ? openId : null // bị lọc mất → đóng ngăn kéo
  const pickLoc = (id) => setParams(id === 'tat-ca' ? {} : { loc: id }, { replace: true })

  const revenue = events.reduce((s, e) => s + e.revenue, 0)
  const sold = events.reduce((s, e) => s + e.sold, 0)
  const selling = events.filter((e) => e.phase === 'on-sale' || e.phase === 'upcoming-sale')
  const capacity = selling.reduce((s, e) => s + e.capacity, 0)
  const sellingSold = selling.reduce((s, e) => s + e.sold, 0)
  const live = counts['dang-ban']
  const pending = events.filter((e) => e.phase === 'pending').length
  const bal = wd.data?.balance
  const nav = NAV.map((n) => (n.id === 'events' && pending ? { ...n, badge: `${pending} CHỜ` } : n))

  const footer = (
    <>
      <div className="rounded-sm border border-bg bg-accent p-5 text-white">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em]">Số dư khả dụng</p>
        <p className="mt-2 font-display text-3xl font-medium leading-tight">{bal ? `${money(bal.available)} ₫` : wd.error ? '—' : 'Đang tải…'}</p>
        <p className="mt-1 text-xs font-medium">
          {bal ? `Đang tạm giữ: ${money(bal.held)} ₫ — rút được sau khi sự kiện diễn xong` : wd.error || `Đã trừ phí sàn ${FEE_RATE}%`}
        </p>
        {bal?.pending > 0 && <p className="mt-1 text-xs font-medium">Chờ duyệt: {money(bal.pending)} ₫</p>}
        <Button variant="light" className="mt-4 w-full" disabled={!bal || bal.available < MIN_WITHDRAW} onClick={() => setWithdrawing(true)}>
          Rút về ngân hàng
        </Button>
      </div>
      <AccountRow />
    </>
  )

  return (
    <DashboardShell
      role="Ban tổ chức"
      nav={nav}
      active={view}
      onNav={onNav}
      footer={footer}
      quickLink={{ to: '/ban-to-chuc/soat-ve', label: 'Soát vé' }}
      eyebrow={data ? `${data.organizer.orgName} · ${data.organizer.code}` : 'Đang tải…'}
      title={VIEW_TITLE[view] ?? `${greeting()}, đây là sổ cái của bạn.`}
      action={
        view === 'ledger' && (
          <Button variant="accent" size="lg" onClick={() => setView('create')}>
            + In vé mới
          </Button>
        )
      }
    >
      {error && <ErrorBox message={error} />}

      {view === 'withdrawals' ? (
        <WithdrawalsView wd={wd} onWithdraw={() => setWithdrawing(true)} />
      ) : view === 'orders' ? (
        <OrdersView events={events} />
      ) : view === 'reports' ? (
        <ReportsView events={events} />
      ) : view === 'gate' ? (
        <GateView />
      ) : (view === 'edit' || view === 'create') && !data ? (
        // chờ hồ sơ Ban tổ chức (điền sẵn ngân hàng, tên BTC) rồi mới dựng wizard
        !error && <p className="text-sm text-muted">Đang tải…</p>
      ) : view === 'edit' ? (
        <EditLoader key={editId} id={editing?.ev.id === editId ? null : editId}>
          {(loaded) => {
            const detail = loaded || editing.detail
            return (
              <EventWizard
                key={editId}
                eventId={editId}
                initial={detail.form}
                mode={detail.editable.mode}
                canEditSaleStart={detail.editable.saleStart}
                payout={data.organizer?.payout}
                organizer={data.organizer}
                draftKey={editDraftKey(editId)}
                onCancel={() => setView('ledger')}
                onDone={() => {
                  setView('ledger')
                  setEditing(null)
                  reload()
                }}
              />
            )
          }}
        </EditLoader>
      ) : view === 'create' ? (
        <EventWizard
          payout={data?.organizer?.payout}
          organizer={data?.organizer}
          draftKey={`event-create:${orgCode}`}
          onCancel={() => setView('ledger')}
          onDone={() => {
            setView('ledger')
            reload()
          }}
        />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard eyebrow="Tổng doanh thu" value={compact(revenue)} note={`từ ${money(sold)} vé đã bán`} />
            <StatCard tone="cobalt" eyebrow="Vé đã xé" value={money(sold)} note={`trên ${money(capacity)} vé đang phát hành`} />
            <StatCard eyebrow="Lấp đầy sân" value={`${capacity ? Math.round((sellingSold / capacity) * 100) : 0}%`} note="trung bình sự kiện đang / sắp mở bán" />
            <StatCard tone="tomato" eyebrow="Đang bán" value={live} note={`${pending} sự kiện chờ sàn đóng dấu`} />
          </div>

          <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
            <Panel
              title="Xấp vé bán ra · 7 ngày"
              action={
                <Toggle
                  items={[
                    { id: 'rev', label: 'Doanh thu' },
                    { id: 'tickets', label: 'Số vé' },
                  ]}
                  value={mode}
                  onChange={setMode}
                />
              }
            >
              {stats ? (
                <BarChart
                  data={stats.days}
                  valueKey={mode === 'rev' ? 'revenue' : 'tickets'}
                  format={(v) => (mode === 'rev' ? compact(v) : money(v))}
                  emptyText="Chưa có đơn trong 7 ngày qua"
                />
              ) : (
                <p className="py-16 text-center text-sm text-muted">Đang tải…</p>
              )}
            </Panel>

            <section className="flex flex-col rounded-sm border border-line bg-surface p-6 tabular-nums">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-medium tracking-[0.1em]">Hoá đơn mới</h2>
                <span className="flex items-center gap-1.5 text-xs font-bold text-ok">
                  <span className="size-2.5 animate-pulse rounded-full bg-ok" /> ĐANG IN
                </span>
              </div>
              <p aria-hidden className="mt-3 overflow-hidden whitespace-nowrap text-muted">- - - - - - - - - - - - - - - - - - - - - - - - - -</p>
              {data?.recentOrders?.length ? (
                <ul className="mt-1 flex-1">
                  {data.recentOrders.map((r) => (
                    <li key={r.id} className="animate-pop border-b border-dashed border-line py-3.5">
                      <div className="flex justify-between gap-3 text-sm font-bold">
                        <span>{r.name}</span>
                        <span className="text-ok">+{money(r.total)}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {r.items} · {ago(r.created_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 flex-1 font-sans text-sm text-muted">Chưa có hoá đơn nào. Khi khách mua vé sự kiện của bạn, hoá đơn sẽ in ra ở đây.</p>
              )}
            </section>
          </div>

          <section id="ngan-keo" className="scroll-mt-6">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
              <h2 className="font-display text-3xl font-medium tracking-tight">Ngăn kéo sự kiện</h2>
              <Toggle items={FILTERS.map((f) => ({ id: f.id, label: `${f.label} (${counts[f.id]})` }))} value={loc} onChange={pickLoc} />
            </div>
            {!data ? (
              <p className="text-sm text-muted">Đang tải…</p>
            ) : events.length ? (
              shown.length ? (
                <ul aria-label="Ngăn kéo sự kiện" className="space-y-5">
                  {shown.map((ev) => (
                    <EventDrawer key={ev.id} ev={ev} open={visibleOpenId === ev.id}
                      onToggle={() => setOpenId((cur) => (cur === ev.id ? null : ev.id))}
                      onEdit={startEdit} onCancel={(e, detail) => setCancelling({ ev: e, detail })} />
                  ))}
                </ul>
              ) : (
                <p className="rounded-sm border border-dashed border-line bg-surface/60 p-8 text-center text-sm text-muted">Không có sự kiện nào ở mục này.</p>
              )
            ) : (
              <div className="rounded-sm border border-dashed border-line bg-surface/60 p-10 text-center">
                <p className="font-display text-2xl font-medium">Ngăn kéo còn trống</p>
                <p className="mt-1 text-sm text-muted">Tạo sự kiện đầu tiên, sàn duyệt xong là khách mua được ngay.</p>
                <Button variant="accent" className="mt-5" onClick={() => setView('create')}>
                  + In vé mới
                </Button>
              </div>
            )}
          </section>
        </>
      )}
      {withdrawing && bal && (
        <WithdrawDialog
          available={bal.available}
          defaults={data?.organizer?.payout}
          onClose={() => setWithdrawing(false)}
          onDone={(r) => {
            if (!r) return wd.reload() // 409: số dư đã đổi
            setWithdrawing(false)
            wd.setData((d) => ({ balance: r.balance, withdrawals: [r.withdrawal, ...(d?.withdrawals || [])] }))
            toast(`Đã gửi yêu cầu rút ${money(r.withdrawal.amount)} ₫`)
          }}
        />
      )}
      {cancelling && (
        <CancelEventDialog
          event={cancelling.ev}
          detail={cancelling.detail}
          onClose={() => setCancelling(null)}
          onDone={(r) => afterCancel(cancelling.ev, r)}
        />
      )}
    </DashboardShell>
  )
}

/** /ban-to-chuc — chưa đăng nhập → đăng nhập; khách → đăng ký BTC; BTC → bàn làm việc */
export default function OrganizerDashboard() {
  const { user, ready } = useAuth()
  if (!ready) return <FullLoader />
  if (!user) return <SignInScreen badge="Ban tổ chức" title="Đăng nhập để tạo sự kiện" desc="Dùng tài khoản TicketNow của bạn. Chưa có tài khoản? Tạo mới chỉ mất một phút." />
  if (user.role === 'admin') return <Navigate to="/quan-tri" replace />
  if (user.role !== 'organizer') return <OrganizerSignup />
  return <OrganizerDesk />
}
