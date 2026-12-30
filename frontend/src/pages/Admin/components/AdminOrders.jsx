import { useEffect, useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { api } from '@/services/api'
import { useApiQuery } from '@/hooks/useOrgOrders'
import { formatVND } from '@/utils/format'
import { orderStatus } from '@/utils/status'
import { normalizeVi } from '@/utils/utils'
import { Panel, Stamp } from '@/components/common/widgets'
import OrdersView, { useDebounced, when } from '@/pages/Organizer/components/OrdersView'
import EventHead from './EventHead'

const control = 'h-10 rounded-sm border border-line bg-surface px-3 text-sm outline-none focus:border-accent'
const th = 'px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em]'
const num = 'px-3 py-3.5 text-right tabular-nums'
const MAX_FOUND = 50 // số đơn khớp tối đa hiện ở trang danh sách
const count = (n) => n.toLocaleString('vi-VN')

function EventTable({ rows, onOpen }) {
  return (
    <div className="overflow-x-auto">
      <table aria-label="Đơn theo sự kiện" className="w-full text-left text-sm sm:min-w-[640px]">
        <thead>
          <tr className="border-b border-line">
            <th className={th}>Sự kiện</th>
            <th className={`${th} text-right`}>Đơn</th>
            <th className={`${th} hidden text-right sm:table-cell`}>Vé bán</th>
            <th className={`${th} hidden text-right sm:table-cell`}>Đã soát</th>
            <th className={`${th} text-right`}>Doanh thu</th>
            <th className="w-8" aria-hidden />
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.eventId} onClick={() => onOpen(e.eventId)} className="group cursor-pointer border-b border-line hover:bg-ink/[0.03]">
              <td className="px-3 py-3.5">
                <button type="button" onClick={(ev) => (ev.stopPropagation(), onOpen(e.eventId))} className="text-left font-semibold underline-offset-4 group-hover:underline">
                  {e.title}
                </button>
                <span className="mt-0.5 block text-xs text-muted">
                  {e.orgName ?? 'Sàn TicketNow'}
                  <span className="hidden sm:inline"> · đơn mới nhất {when(e.lastOrderAt)}</span>
                </span>
              </td>
              <td className={num}>{count(e.orders)}</td>
              <td className={`${num} hidden sm:table-cell`}>{count(e.tickets)}</td>
              <td className={`${num} hidden sm:table-cell`}>
                {count(e.checkedIn)}/{count(e.tickets)}
              </td>
              <td className={`${num} font-semibold whitespace-nowrap`}>{formatVND(e.revenue)}</td>
              <td className="pr-2 text-muted">
                <ChevronRight className="size-4" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Tìm mã đơn / khách ở trang danh sách: đơn khớp, xếp dưới tên từng sự kiện */
function FoundOrders({ q, organizerId, onOpen }) {
  const { data, error, loading } = useApiQuery('/admin/orders', { q, organizerId, pageSize: MAX_FOUND })
  const groups = new Map()
  for (const o of data?.orders ?? []) groups.set(o.eventId, [...(groups.get(o.eventId) ?? []), o])
  return (
    <section aria-label="Đơn khớp" className="mt-7">
      <h3 className="font-sans text-sm font-bold tracking-normal">Đơn khớp{data && !loading ? ` (${count(data.total)})` : ''}</h3>
      {error ? (
        <p className="mt-3 text-sm font-semibold text-danger">{error}</p>
      ) : loading ? (
        <p className="mt-3 text-sm text-muted">Đang tìm…</p>
      ) : !groups.size ? (
        <p className="mt-3 text-sm text-muted">Không có đơn nào khớp.</p>
      ) : (
        <>
          {[...groups].map(([eventId, orders]) => (
            <div key={eventId} className="mt-4">
              <p className="border-b border-line pb-2 text-sm font-semibold">{orders[0].eventTitle}</p>
              <ul className="divide-y divide-line">
                {orders.map((o) => {
                  const st = orderStatus(o.status)
                  return (
                    <li key={o.id}>
                      <button type="button" onClick={() => onOpen(eventId, o.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-1 py-3 text-left text-sm hover:bg-ink/[0.03] sm:grid-cols-[130px_minmax(0,1fr)_auto_96px]">
                        <span className="font-semibold tabular-nums">{o.id}</span>
                        <span className="col-start-1 truncate text-muted sm:col-start-auto">
                          {o.buyerName} · {o.buyerPhone || o.buyerEmail}
                        </span>
                        <span className="col-start-2 row-start-1 text-right font-semibold tabular-nums sm:col-start-auto sm:row-start-auto">{formatVND(o.total)}</span>
                        <span className="text-right">
                          <Stamp tone={st.tone}>{st.label}</Stamp>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
          {data.total > MAX_FOUND && <p className="mt-3 text-xs text-muted">Chỉ hiện {MAX_FOUND} đơn mới nhất. Gõ thêm để thu hẹp.</p>}
        </>
      )}
    </section>
  )
}

/** Sổ đơn toàn sàn, 2 trang: danh sách sự kiện có đơn → đơn của một sự kiện (eventId nằm trên địa chỉ).
 *  query: từ khoá mở sẵn trong trang sự kiện; onOpen(eventId, query?) / onBack / onMoney do trang quản trị đổi địa chỉ. */
export default function AdminOrders({ eventId = null, query = '', onOpen, onBack, onMoney }) {
  const [orgs, setOrgs] = useState([])
  const [organizerId, setOrganizerId] = useState('')
  const [text, setText] = useState('')
  const q = useDebounced(text.trim())
  const { data, error, loading, reload } = useApiQuery('/admin/order-events', { organizerId })

  useEffect(() => {
    api('/admin/organizers')
      .then((d) => setOrgs(d.organizers))
      .catch(() => {})
  }, [])

  const events = data?.events ?? []
  if (eventId) {
    return (
      <div className="space-y-6">
        <EventHead eventId={eventId} known={events.find((e) => e.eventId === eventId)} waiting={!data && loading} onBack={onBack} link={{ label: 'Xem tiền của sự kiện này', onClick: () => onMoney(eventId) }} />
        <OrdersView key={`${eventId}-${query}`} scope="admin" oneEvent extraFilters={{ eventId }} initialQuery={query} />
      </div>
    )
  }

  const shown = q ? events.filter((e) => normalizeVi(e.title).includes(normalizeVi(q))) : events
  return (
    <Panel title="Sổ đơn hàng">
      <div className="mb-5 flex flex-col gap-3 lg:flex-row">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input type="search" aria-label="Tìm sự kiện, mã đơn, khách" placeholder="Tìm sự kiện, mã đơn, tên, email, SĐT" value={text} onChange={(e) => setText(e.target.value)} className={`${control} w-full pl-9`} />
        </label>
        <select aria-label="Ban tổ chức" value={organizerId} onChange={(e) => setOrganizerId(e.target.value)} className={`${control} lg:max-w-xs`}>
          <option value="">Mọi ban tổ chức</option>
          {orgs.map((o) => (
            <option key={o.userId} value={String(o.userId)}>
              {o.orgName}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <div className="py-8 text-center text-sm">
          <p className="font-semibold text-danger">{error}</p>
          <button type="button" onClick={reload} className="mt-2 font-bold underline">
            Thử lại
          </button>
        </div>
      ) : !data ? (
        <p className="py-10 text-center text-sm text-muted">Đang tải…</p>
      ) : shown.length ? (
        <EventTable rows={shown} onOpen={onOpen} />
      ) : (
        <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">{q ? 'Không có sự kiện nào trùng tên' : 'Chưa có đơn hàng nào'}</p>
      )}
      {q && <FoundOrders q={q} organizerId={organizerId} onOpen={onOpen} />}
    </Panel>
  )
}
