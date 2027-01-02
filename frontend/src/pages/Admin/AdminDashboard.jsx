import { useCallback, useEffect, useState } from 'react'
import { ExternalLink, Search, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '@/services/api'
import { useApiQuery } from '@/hooks/useOrgOrders'
import { useOrgReport } from '@/hooks/useOrgReport'
import { normalizeVi } from '@/utils/utils'
import { useAuth } from '@/context/AuthProvider'
import { AccountRow, ForbiddenScreen, FullLoader, SignInScreen } from '@/components/layout/Access'
import DashboardShell from '@/components/layout/DashboardShell'
import AdminOrders from '@/pages/Admin/components/AdminOrders'
import ApplicationsView from '@/pages/Admin/components/ApplicationsView'
import OrganizersView from '@/pages/Admin/components/OrganizersView'
import TicketLookup from '@/pages/Admin/components/TicketLookup'
import EventPreview from '@/pages/Admin/components/EventPreview'
import EventReportsView from '@/pages/Admin/components/EventReportsView'
import EventHead from '@/pages/Admin/components/EventHead'
import FinanceView from '@/pages/Admin/components/FinanceView'
import BankLedgerView from '@/pages/Admin/components/BankLedgerView'
import UsersView from '@/pages/Admin/components/UsersView'
import ResaleListingsView from '@/pages/Admin/components/ResaleListingsView'
import AuditView, { AuditFeed } from '@/pages/Admin/components/AuditView'
import DeskQueue, { useDeskQueue } from '@/pages/Admin/components/DeskQueue'
import PendingCard from '@/pages/Admin/components/PendingCard'
import AdminEventList from '@/pages/Admin/components/AdminEventList'
import CancelEventDialog from '@/pages/Organizer/components/CancelEventDialog'
import ReportsView from '@/pages/Organizer/components/ReportsView'
import { BarChart, Panel, Toggle } from '@/components/common/widgets'
import { useToast } from '@/components/common/Toast'

const money = (n) => Math.round(n).toLocaleString('vi-VN')
const compact = (n) => (n >= 1e9 ? `${(n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ` : n >= 1e6 ? `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr` : `${money(n)} ₫`)
const MODES = [
  { id: 'revenue', label: 'Doanh thu' },
  { id: 'tickets', label: 'Số vé' },
]

/** 5 nhóm menu; mỗi nhóm (trừ Bàn làm việc) có tab con — ?muc=nhóm&tab=tab con */
const GROUP_TITLE = { events: 'Sự kiện', people: 'Ban tổ chức & người dùng', orders: 'Đơn & vé', money: 'Tiền', audit: 'Nhật ký thao tác' }
const SUBTABS = {
  events: ['pending', 'open', 'closed', 'reported'],
  people: ['organizers', 'applications', 'users'],
  orders: ['ledger', 'listings'],
  money: ['reports', 'withdrawals', 'refunds', 'bank'],
}

const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** 6 tuần gần nhất: từ thứ Hai của 5 tuần trước tới hôm nay */
function sixWeeks() {
  const today = new Date()
  const monday = new Date(today)
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7) - 35)
  return { from: isoDay(monday), to: isoDay(today) }
}

/* ==================== Bàn làm việc của sàn ==================== */
function AdminDesk() {
  const toast = useToast()
  // Nhóm (?muc=), tab con (?tab=), sự kiện đang mở trong sổ đơn / tiền (?sk=, kèm từ khoá ?q=) và hồ sơ đang xem trước (?xem=) nằm trên địa chỉ → tải lại trang vẫn ở nguyên chỗ
  const [params, setParams] = useSearchParams()
  const group = GROUP_TITLE[params.get('muc')] ? params.get('muc') : 'desk'
  const tab = SUBTABS[group]?.includes(params.get('tab')) ? params.get('tab') : SUBTABS[group]?.[0]
  const previewId = Number(params.get('xem')) || null
  const openEvent = Number(params.get('sk')) || null
  const patchParams = (patch) => {
    const next = { muc: group === 'desk' ? null : group, tab: params.get('tab'), sk: openEvent, q: params.get('q') || null, xem: previewId, ...patch }
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v != null && v !== 'desk').map(([k, v]) => [k, String(v)])))
  }
  // Đổi nhóm / tab / sự kiện: về đầu trang, bỏ sự kiện đang mở trừ khi chỉ rõ
  const go = (muc, sub = null, sk = null, q = null) => {
    patchParams({ muc, tab: sub, sk, q })
    if (sk || openEvent) window.scrollTo(0, 0)
  }
  const setPreviewId = (id) => patchParams({ xem: id })
  const [query, setQuery] = useState('')
  const [data, setData] = useState(null)
  const [mode, setMode] = useState('revenue')
  const [weeks] = useState(sixWeeks)
  const { data: report } = useOrgReport({ ...weeks, groupBy: 'week' }, '/admin/reports')
  const [cancelling, setCancelling] = useState(null) // summary sự kiện đang gỡ từ màn xem trước
  const [refresh, setRefresh] = useState(0) // tăng → các màn con tải lại

  const load = useCallback(() => api('/admin/overview').then(setData).catch((err) => toast(err.message)), [toast])

  useEffect(() => {
    load()
    const t = setInterval(load, 20000)
    return () => clearInterval(t)
  }, [load])

  const pending = data?.pending || []
  const t = data?.totals
  const queue = useDeskQueue({ pending, stale: [], refresh })
  const moneyBadge = queue.items.filter((i) => i.kind === 'money').length
  const refundBadge = queue.items.filter((i) => i.kind === 'refund').length
  const signupBadge = queue.items.filter((i) => i.kind === 'signup').length
  const bankBadge = useApiQuery('/admin/bank-transactions', { status: 'open', page: 1, r: refresh }).data?.openCount || 0 // tiền về mà không ra vé
  const reported = useApiQuery('/admin/event-reports', { r: refresh })
  const twoFactor = useApiQuery('/admin/totp', {}).data
  const reportBadge = reported.data?.openCount || 0
  const abuseBadge = queue.items.filter((i) => i.kind === 'abuse').length

  const NAV = [
    { id: 'desk', label: 'Bàn làm việc' },
    { id: 'events', label: 'Sự kiện', badge: pending.length + reportBadge || null },
    { id: 'people', label: 'Ban tổ chức & người dùng', badge: signupBadge || null },
    { id: 'orders', label: 'Đơn & vé', badge: abuseBadge || null },
    { id: 'money', label: 'Tiền', badge: moneyBadge + refundBadge + bankBadge || null },
  ]

  /** Duyệt nhanh ngoài danh sách: còn mục chưa đạt hoặc BTC bị khoá thì mở hồ sơ để xem, không duyệt thẳng */
  const canApprove = async (item) => {
    try {
      const { review } = await api(`/admin/events/${item.id}`)
      if (!review.organizerStats?.locked && !review.checklist.some((i) => i.status === 'fail')) return true
      toast('Hồ sơ còn mục chưa đạt, hãy xem lại trước khi duyệt')
      setPreviewId(item.id)
    } catch (err) {
      toast(err.message)
    }
    return false
  }

  /** Gửi quyết định lên máy chủ; trả về true nếu thành công */
  const decide = async (item, kind, reason) => {
    try {
      await api(`/admin/events/${item.id}/review`, { method: 'POST', body: { decision: kind, reason } })
      await new Promise((r) => setTimeout(r, 500)) // cho con dấu kịp hiện
      toast(kind === 'approve' ? `Đã duyệt “${item.title}”: sự kiện đã lên trang chủ` : `Đã trả lại hồ sơ “${item.title}” cho ban tổ chức`)
      load()
      setRefresh((n) => n + 1)
      return true
    } catch (err) {
      toast(err.message)
      load()
      return false
    }
  }
  const refreshAll = () => {
    load()
    setRefresh((n) => n + 1)
  }
  const afterAdminCancel = (r) => {
    setCancelling(null)
    setPreviewId(null)
    toast(`Đã gỡ sự kiện và hoàn tiền ${r.refundedOrders} đơn`)
    refreshAll()
  }

  const q = normalizeVi(query)
  const shownPending = q ? pending.filter((p) => normalizeVi(`${p.title} ${p.orgName}`).includes(q)) : pending
  const taskCount = queue.items.length

  const subTabs = {
    events: [
      { id: 'pending', label: `Chờ duyệt (${pending.length})` },
      { id: 'open', label: 'Đang mở bán' },
      { id: 'closed', label: 'Đã đóng đơn' },
      { id: 'reported', label: `Bị báo cáo${reportBadge ? ` (${reportBadge})` : ''}` },
    ],
    people: [
      { id: 'organizers', label: 'Ban tổ chức' },
      { id: 'applications', label: `Hồ sơ đăng ký${signupBadge ? ` (${signupBadge})` : ''}` },
      { id: 'users', label: 'Người dùng' },
    ],
    orders: [
      { id: 'ledger', label: 'Sổ đơn & tra vé' },
      { id: 'listings', label: 'Tin bán lại' },
    ],
    money: [
      { id: 'reports', label: 'Báo cáo doanh thu' },
      { id: 'withdrawals', label: `Rút tiền${moneyBadge ? ` (${moneyBadge})` : ''}` },
      { id: 'refunds', label: `Hoàn tiền${refundBadge ? ` (${refundBadge})` : ''}` },
      { id: 'bank', label: `Đối soát${bankBadge ? ` (${bankBadge})` : ''}` },
    ],
  }[group]

  const content = {
    desk: (
      <>
        <section>
          <p className="max-w-3xl font-display text-3xl font-normal leading-tight tracking-tight text-balance sm:text-[40px]">
            {data ? (taskCount ? `Hôm nay có ${taskCount} việc cần bạn quyết định` : 'Hôm nay không còn việc nào chờ bạn') : 'Đang tải…'}
          </p>
          <p className="mt-3 flex flex-wrap gap-x-7 gap-y-1 text-sm text-ink-2">
            <span>
              <b className="text-xl font-semibold tabular-nums text-ink">{pending.length}</b> sự kiện chờ duyệt
            </span>
            <span>
              <b className="text-xl font-semibold tabular-nums text-ink">{signupBadge}</b> hồ sơ Ban tổ chức
            </span>
            <span>
              <b className="text-xl font-semibold tabular-nums text-ink">{moneyBadge}</b> yêu cầu rút tiền
            </span>
            {bankBadge > 0 && (
              <button type="button" onClick={() => go('money', 'bank')} className="text-danger underline underline-offset-2">
                <b className="text-xl font-semibold tabular-nums">{bankBadge}</b> khoản tiền cần đối soát
              </button>
            )}
            {reportBadge > 0 && (
              <button type="button" onClick={() => go('events', 'reported')} className="text-danger underline underline-offset-2">
                <b className="text-xl font-semibold tabular-nums">{reportBadge}</b> sự kiện bị báo cáo
              </button>
            )}
            <span className={abuseBadge ? 'text-danger' : ''}>
              <b className="text-xl font-semibold tabular-nums">{abuseBadge}</b> tin bán lại đáng ngờ
            </span>
          </p>
          {twoFactor?.enabled === false && (
            <p className="mt-4 text-sm text-danger">
              Tài khoản này chưa bật xác thực 2 lớp.{' '}
              <Link to="/tai-khoan" className="font-semibold underline underline-offset-2">Bật ngay</Link>
            </p>
          )}
        </section>
        <div className="flex flex-wrap items-start gap-8">
          <div className="min-w-0 flex-[999_1_560px]">
            <DeskQueue queue={queue} onPreview={setPreviewId} onDecideEvent={async (item, kind, reason) => (await canApprove(item)) && decide(item, kind, reason)} onGo={go} />
          </div>
          <div className="min-w-0 max-w-md flex-1 basis-96 space-y-7 overflow-hidden">
            <section aria-label="Doanh thu toàn sàn">
              <h2 className="text-xs font-semibold tracking-[0.1em] text-muted uppercase">Doanh thu toàn sàn</h2>
              <p className="mt-1 font-display text-4xl font-normal tracking-tight tabular-nums">{compact(t?.revenue ?? 0)}</p>
              <p className="text-xs text-muted">
                {`phí sàn 5%: ${compact(t?.fee ?? 0)} · phí bán lại: ${compact(t?.resaleFee ?? 0)} · sàn tự bán: ${compact(t?.platformRevenue ?? 0)}`}
              </p>
              <p className="mt-1 text-xs text-muted">
                {money(t?.tickets ?? 0)} vé · {money(t?.orders ?? 0)} đơn · {money(t?.customers ?? 0)} khách · {t?.organizers ?? 0} ban tổ chức
              </p>
              <div className="mt-3">
                <Toggle items={MODES} value={mode} onChange={setMode} />
              </div>
              <div className="mt-3">
                {report ? (
                  <BarChart
                    data={report.series.map((w) => ({ ...w, date: w.key }))}
                    valueKey={mode}
                    format={mode === 'revenue' ? compact : (v) => v.toLocaleString('vi-VN')}
                    emptyText="Chưa có đơn trong 6 tuần qua"
                  />
                ) : (
                  <p className="grid h-40 place-items-center text-sm text-muted">Đang tải…</p>
                )}
              </div>
            </section>
            <AuditFeed refresh={refresh} onMore={() => go('audit')} />
          </div>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <ExternalLink className="size-3.5" />
          <Link to="/" className="inline-flex min-h-11 items-center underline md:min-h-0 underline-offset-2 hover:text-ink">
            Xem trang khách
          </Link>
          để kiểm tra sự kiện vừa duyệt.
        </p>
      </>
    ),
    events:
      tab === 'reported' ? (
        <EventReportsView query={reported} onPreview={setPreviewId} />
      ) : tab === 'open' || tab === 'closed' ? (
        <AdminEventList key={tab} group={tab} onPreview={setPreviewId} refresh={refresh} />
      ) : (
        <section id="ho-so">
          <label className="relative mb-4 block w-full sm:w-80">
            <span className="sr-only">Lọc hồ sơ chờ duyệt</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Lọc hồ sơ chờ duyệt…" className="h-11 w-full rounded-sm border border-line bg-surface pl-11 pr-10 text-sm outline-none focus:border-accent" />
            {query && (
              <button type="button" aria-label="Xoá tìm kiếm" onClick={() => setQuery('')} className="absolute right-3 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full hover:bg-ink/10">
                <X className="size-4" />
              </button>
            )}
          </label>
          {!data ? (
            <p className="text-sm text-muted">Đang tải…</p>
          ) : shownPending.length ? (
            <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {shownPending.map((p) => (
                <PendingCard key={p.id} item={p} canApprove={canApprove} onDecide={decide} onPreview={setPreviewId} />
              ))}
            </ul>
          ) : (
            <p className="rounded-sm border border-dashed border-line p-6 text-center text-sm text-muted">
              {q ? 'Không có hồ sơ khớp tìm kiếm.' : 'Không còn hồ sơ nào chờ duyệt. Khi Ban tổ chức gửi sự kiện mới, hồ sơ sẽ xuất hiện ở đây.'}
            </p>
          )}
        </section>
      ),
    people: tab === 'users' ? <UsersView /> : tab === 'applications' ? <ApplicationsView onChanged={() => setRefresh((n) => n + 1)} /> : <OrganizersView onPreview={setPreviewId} refresh={refresh} />,
    orders:
      tab === 'listings' ? (
        <ResaleListingsView onChanged={() => setRefresh((n) => n + 1)} />
      ) : (
        <section id="so-don" className="min-w-0 space-y-6">
          {!openEvent && <TicketLookup onShowOrder={(orderId, eventId) => go('orders', null, eventId, orderId)} />}
          <AdminOrders eventId={openEvent} query={params.get('q') || ''} onOpen={(id, q) => go('orders', null, id, q)} onBack={() => go('orders')} onMoney={(id) => go('money', null, id)} />
        </section>
      ),
    money: tab === 'withdrawals' || tab === 'refunds' ? <FinanceView key={tab} refunds={tab === 'refunds'} initialScope={params.get('q') === 'resale' ? 'resale' : 'org'} onChanged={refreshAll} /> : tab === 'bank' ? <BankLedgerView onChanged={() => setRefresh((n) => n + 1)} /> : (
      <ReportsView
        scope="admin"
        focusEvent={openEvent}
        onOpenEvent={(id) => go('money', null, id)}
        head={(row, waiting) => <EventHead eventId={openEvent} known={row} waiting={waiting} onBack={() => go('money')} link={{ label: 'Xem đơn của sự kiện này', onClick: () => go('orders', null, openEvent) }} />}
      />
    ),
    audit: <AuditView />,
  }[group]

  return (
    <DashboardShell
      role="Quản trị sàn"
      roleTone="cobalt"
      nav={NAV}
      active={group === 'audit' ? 'desk' : group}
      onNav={(id) => go(id)}
      footer={<AccountRow />}
      eyebrow={`Toàn sàn · ${new Date().toLocaleDateString('vi-VN', { month: '2-digit', year: 'numeric' })}`}
      title={GROUP_TITLE[group] ?? 'Bàn làm việc của sàn'}
    >
      {subTabs && <Toggle items={subTabs} value={tab} onChange={(id) => go(group, id)} />}
      {content}
      {previewId != null && (
        <EventPreview
          key={`${previewId}-${refresh}`}
          eventId={previewId}
          paused={cancelling != null}
          onClose={() => setPreviewId(null)}
          onReview={async (kind, reason) => {
            const item = pending.find((p) => p.id === previewId) || { id: previewId, title: 'sự kiện' }
            const ok = await decide(item, kind, reason)
            if (ok) refreshAll()
            return ok
          }}
          onCancel={(s) => setCancelling(s)}
        />
      )}
      {cancelling && (
        <CancelEventDialog
          scope="admin"
          event={cancelling}
          detail={{ money: { orders: cancelling.sold, revenue: cancelling.revenue, unit: 'vé' } }}
          onClose={() => {
            setCancelling(null)
            refreshAll()
          }}
          onDone={afterAdminCancel}
        />
      )}
    </DashboardShell>
  )
}

/** /quan-tri — chỉ tài khoản quản trị */
export default function AdminDashboard() {
  const { user, ready } = useAuth()
  if (!ready) return <FullLoader />
  if (!user) return <SignInScreen badge="Quản trị sàn" title="Đăng nhập quản trị" desc="Khu vực dành riêng cho tài khoản quản trị của TicketNow." allowRegister={false} />
  if (user.role !== 'admin') return <ForbiddenScreen desc="Trang này chỉ dành cho tài khoản quản trị sàn. Nếu bạn là Ban tổ chức, hãy vào “Tạo sự kiện” ở trang chủ." />
  return <AdminDesk />
}
