import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { useOrgOrders } from '@/hooks/useOrgOrders'
import { formatVND } from '@/utils/format'
import { orderStatus } from '@/utils/status'
import { Panel, StatCard, Stamp, Toggle } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import DateInput from '@/components/common/DateInput'

const STATUS_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'paid', label: 'Đã trả' },
  { id: 'refunded', label: 'Đã hoàn' },
  { id: 'cancelled', label: 'Đã huỷ' },
]
const ENDPOINT = { organizer: '/organizer/orders', admin: '/admin/orders' }
const DEBOUNCE_MS = 300

const pad = (n) => String(n).padStart(2, '0')
export const when = (iso) => {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}
const input = 'h-10 rounded-sm border border-line bg-surface px-3 text-sm outline-none focus:border-accent'

/** Gõ xong DEBOUNCE_MS mới đổi giá trị (không gọi API theo từng phím) */
export function useDebounced(value) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [value])
  return v
}

/**
 * Hoá đơn & đơn hàng: tìm, lọc, tổng hợp, phân trang.
 * scope='admin' → /admin/orders; extraFilters (vd. { organizerId }) và children (ô lọc thêm) do Admin truyền vào.
 * oneEvent: đang xem đơn của đúng một sự kiện → không lặp tên sự kiện ở từng dòng.
 * initialQuery: từ khoá có sẵn (Admin bấm "Xem đơn trong sổ" từ ô tra mã vé).
 */
export default function OrdersView({ events = [], scope = 'organizer', extraFilters = {}, initialQuery = '', oneEvent = false, children }) {
  const [text, setText] = useState(initialQuery)
  const q = useDebounced(text.trim())
  const [filters, setFilters] = useState({ eventId: '', status: 'all', from: '', to: '' })
  const [page, setPage] = useState(1)
  const { data, error, loading } = useOrgOrders({ q, ...filters, ...extraFilters, page }, ENDPOINT[scope])

  // Đổi bộ lọc / từ khoá → về trang 1
  const setFilter = (k, v) => {
    setFilters((f) => ({ ...f, [k]: v }))
    setPage(1)
  }
  const extraKey = JSON.stringify(extraFilters)
  useEffect(() => setPage(1), [q, extraKey])

  const orders = data?.orders || []
  const total = data?.total ?? 0
  const pageSize = data?.pageSize ?? 20
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const s = data?.summary

  return (
    <div className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-3">
        <StatCard eyebrow="Đơn đã thanh toán" value={(s?.paidOrders ?? 0).toLocaleString('vi-VN')} note={`trong ${total.toLocaleString('vi-VN')} đơn khớp bộ lọc`} />
        <StatCard tone="cobalt" eyebrow="Doanh thu đã thu" value={formatVND(s?.paidRevenue ?? 0)} note="tiền khách trả, đã trừ giảm giá" />
        <StatCard tone="forest" eyebrow="Vé đã bán" value={(s?.tickets ?? 0).toLocaleString('vi-VN')} note="của các đơn đã thanh toán" />
      </div>

      <Panel title={oneEvent ? 'Đơn của sự kiện' : 'Sổ đơn hàng'}>
        <div className="mb-5 flex flex-col gap-3">
          <div className="flex flex-col gap-3 lg:flex-row">
            <label className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                aria-label="Tìm mã đơn, tên, email, SĐT"
                placeholder="Tìm mã đơn, tên, email, SĐT"
                value={text}
                onChange={(e) => setText(e.target.value)}
                className={`${input} w-full pl-9`}
              />
            </label>
            {(scope !== 'admin' || events.length > 0) && (
              <select aria-label="Sự kiện" value={filters.eventId} onChange={(e) => setFilter('eventId', e.target.value)} className={`${input} lg:max-w-xs`}>
                <option value="">Tất cả sự kiện</option>
                {events.map((ev) => (
                  <option key={ev.id} value={String(ev.id)}>
                    {ev.title}
                  </option>
                ))}
              </select>
            )}
            {children}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Toggle items={STATUS_TABS} value={filters.status} onChange={(v) => setFilter('status', v)} />
            <label className="flex items-center gap-2 text-sm font-semibold sm:ml-auto">
              Từ
              <DateInput aria-label="Từ ngày" value={filters.from} onChange={(v) => setFilter('from', v)} className={input} />
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold">
              đến
              <DateInput aria-label="Đến ngày" value={filters.to} onChange={(v) => setFilter('to', v)} className={input} />
            </label>
          </div>
        </div>

        {error && <p className="mb-4 rounded-sm border border-danger bg-danger/10 px-4 py-3 text-sm font-semibold text-danger">{error}</p>}

        {!data && loading ? (
          <p className="py-10 text-center text-sm text-muted">Đang tải…</p>
        ) : orders.length === 0 ? (
          <p className="rounded-sm border border-dashed border-line py-10 text-center text-sm text-muted">Không có đơn nào khớp bộ lọc</p>
        ) : (
          <ul className="divide-y-2 divide-ink/10 border-y border-line">
            {orders.map((o) => {
              const st = orderStatus(o.status)
              return (
                <li key={o.id} className="grid gap-2 py-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1.4fr)_7rem_6rem] md:items-center md:gap-4">
                  <div>
                    <p className="tabular-nums text-sm font-semibold">{o.id}</p>
                    <p className="text-xs text-muted">{when(o.createdAt)}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{o.buyerName}</p>
                    <p className="truncate text-xs text-muted">
                      {o.buyerEmail} · {o.buyerPhone}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm">{oneEvent ? o.items : o.eventTitle}</p>
                    <p className="truncate text-xs text-muted">
                      {!oneEvent && `${o.items} · `}đã soát {o.checkedIn}/{o.tickets}
                      {scope === 'admin' && !oneEvent && ` · ${o.orgName ?? 'Sàn TicketNow'}`}
                    </p>
                  </div>
                  <p className="tabular-nums text-sm font-semibold md:text-right">{formatVND(o.total)}</p>
                  <div>
                    <Stamp tone={st.tone}>{st.label}</Stamp>
                  </div>
                  {o.answers?.length > 0 && (
                    <details className="text-sm md:col-span-5">
                      <summary className="cursor-pointer text-xs font-bold text-accent">Câu trả lời ({o.answers.length})</summary>
                      <dl className="mt-2 space-y-1 rounded-sm bg-bg p-3">
                        {o.answers.map((a) => (
                          <div key={a.label} className="grid gap-x-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                            <dt className="text-xs text-muted">{a.label}</dt>
                            <dd className="font-semibold">{a.value}</dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        <div className="mt-5 flex items-center justify-between gap-3">
          <Button variant="light" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Trang trước
          </Button>
          <span className="tabular-nums text-xs font-semibold">
            Trang {page} / {pages}
          </span>
          <Button variant="light" size="sm" disabled={page * pageSize >= total} onClick={() => setPage((p) => p + 1)}>
            Trang sau
          </Button>
        </div>
      </Panel>
    </div>
  )
}
