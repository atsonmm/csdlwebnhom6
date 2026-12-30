import { useMemo, useState } from 'react'
import { useOrgReport } from '@/hooks/useOrgReport'
import { ChevronRight } from 'lucide-react'
import { useApiQuery } from '@/hooks/useOrgOrders'
import { formatVND } from '@/utils/format'
import { cn } from '@/utils/utils'
import { BarChart, Panel, Progress, StatCard, Toggle } from '@/components/common/widgets'

const RANGES = [
  { id: '7', label: '7 ngày', days: 7 },
  { id: '30', label: '30 ngày', days: 30 },
  { id: '90', label: '90 ngày', days: 90 },
  { id: 'custom', label: 'Tuỳ chọn' },
]
const GROUPS = [
  { id: 'day', label: 'Ngày' },
  { id: 'week', label: 'Tuần' },
  { id: 'month', label: 'Tháng' },
]
const MODES = [
  { id: 'revenue', label: 'Doanh thu' },
  { id: 'tickets', label: 'Số vé' },
]
const ENDPOINT = { organizer: '/organizer/reports', admin: '/admin/reports' }

const pad = (n) => String(n).padStart(2, '0')
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** [from, to] của n ngày gần nhất, kết thúc hôm nay (giờ máy = giờ VN của người dùng) */
function lastDays(n) {
  const to = new Date()
  const from = new Date()
  from.setDate(from.getDate() - (n - 1))
  return [iso(from), iso(to)]
}
const input = 'h-10 rounded-sm border border-line bg-surface px-3 text-sm outline-none focus:border-accent'
const th = 'px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em]'
const td = 'px-3 py-3'

/** % so với kỳ trước: ▲ xanh / ▼ đỏ / — khi null */
function Change({ pct }) {
  if (pct === null || pct === undefined) return <span className="text-muted">—</span>
  const up = pct >= 0
  return (
    <span className={cn('font-bold', up ? 'text-ok' : 'text-danger')}>
      {up ? '▲' : '▼'} {Math.abs(pct).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%
    </span>
  )
}

/** Khách mua nhiều nhất (GET /organizer/top-customers, DENSE_RANK — cùng số tiền thì cùng hạng) */
function TopCustomers({ from, to }) {
  const { data, error, loading, reload } = useApiQuery('/organizer/top-customers', { from, to })
  const list = data?.customers || []
  return (
    <Panel title="Khách mua nhiều nhất">
      {error ? (
        <div className="space-y-2 text-center">
          <p className="text-sm font-semibold text-danger">{error}</p>
          <button type="button" onClick={reload} className="text-sm font-bold underline">
            Thử lại
          </button>
        </div>
      ) : !data && loading ? (
        <p className="py-8 text-center text-sm text-muted">Đang tải…</p>
      ) : !list.length ? (
        <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">Chưa có khách trong khoảng này</p>
      ) : (
        <div className="overflow-x-auto">
          <table aria-label="Khách mua nhiều nhất" className="w-full min-w-[620px] text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>Hạng</th>
                <th className={th}>Khách</th>
                <th className={`${th} text-right`}>Đơn</th>
                <th className={`${th} text-right`}>Vé</th>
                <th className={`${th} text-right`}>Đã chi</th>
                <th className={`${th} text-right`}>Mua gần nhất</th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.userId} className="border-b border-line">
                  <td className={`${td} font-display text-xl font-medium`}>{c.rank}</td>
                  <td className={td}>
                    <span className="block font-semibold">{c.name}</span>
                    <span className="block text-xs text-muted">
                      {c.email}
                      {c.phone && ` · ${c.phone}`}
                    </span>
                  </td>
                  <td className={`${td} text-right tabular-nums`}>{c.orders}</td>
                  <td className={`${td} text-right tabular-nums`}>{c.tickets}</td>
                  <td className={`${td} text-right tabular-nums font-semibold`}>{formatVND(c.spent)}</td>
                  <td className={`${td} text-right text-xs text-muted`}>{new Date(c.lastOrderAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

/** focusEvent + onOpenEvent (Admin): danh sách sự kiện bấm được → báo cáo riêng của sự kiện đó, có hạng vé; head(row, waiting) vẽ đầu trang.
 *  Báo cáo doanh thu: khoảng nhanh / tuỳ chọn, gom Ngày-Tuần-Tháng, 4 số tổng, biểu đồ, bảng theo sự kiện + hạng vé */
export default function ReportsView({ events = [], scope = 'organizer', extraFilters = {}, focusEvent = null, onOpenEvent, head, children }) {
  const [range, setRange] = useState('30')
  const [custom, setCustom] = useState(() => lastDays(30))
  const [groupBy, setGroupBy] = useState('day')
  const [eventId, setEventId] = useState('')
  const [mode, setMode] = useState('revenue')

  const [from, to] = useMemo(() => (range === 'custom' ? custom : lastDays(RANGES.find((r) => r.id === range).days)), [range, custom])
  const res = useOrgReport({ from, to, eventId: focusEvent ?? eventId, groupBy, ...extraFilters }, ENDPOINT[scope])
  const { error, loading } = res
  // Vừa mở / rời một sự kiện: không để số của trang trước nằm dưới tên trang mới
  const data = scope === 'admin' && (res.dataParams?.eventId || null) !== focusEvent ? null : res.data

  const pickRange = (id) => {
    if (id === 'custom') setCustom([from, to]) // giữ khoảng đang xem làm điểm bắt đầu
    setRange(id)
  }

  const t = data?.totals
  const empty = data && t.revenue === 0 && data.byEvent.length === 0
  const chartData = (data?.series || []).map((s) => ({ ...s, date: s.key }))

  const chartPanel = data && (
    <Panel title={mode === 'revenue' ? 'Doanh thu theo thời gian' : 'Số vé theo thời gian'} action={<Toggle items={MODES} value={mode} onChange={setMode} />}>
      <BarChart data={chartData} valueKey={mode} format={mode === 'revenue' ? formatVND : (v) => v.toLocaleString('vi-VN')} />
    </Panel>
  )
  const periodPanel = data && (
    <Panel title="Theo kỳ">
      <div className="overflow-x-auto">
        <table aria-label="Theo kỳ" className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Kỳ</th>
              <th className={`${th} text-right`}>Vé</th>
              <th className={`${th} text-right`}>Doanh thu</th>
              <th className={`${th} text-right`}>Luỹ kế</th>
              <th className={`${th} text-right`}>So với kỳ trước</th>
            </tr>
          </thead>
          <tbody>
            {data.series.map((s) => (
              <tr key={s.key} className="border-b border-line">
                <td className={`${td} tabular-nums`}>{s.label || s.key}</td>
                <td className={`${td} text-right tabular-nums`}>{s.tickets.toLocaleString('vi-VN')}</td>
                <td className={`${td} text-right tabular-nums`}>{formatVND(s.revenue)}</td>
                <td className={`${td} text-right tabular-nums font-semibold`}>{formatVND(s.cumulative ?? 0)}</td>
                <td className={`${td} text-right tabular-nums`}>
                  <Change pct={s.changePct} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
  const eventsPanel = data && (
    <Panel title="Theo sự kiện">
      <div className="overflow-x-auto">
        <table aria-label="Theo sự kiện" className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Hạng</th>
              <th className={th}>Sự kiện</th>
              <th className={`${th} text-right`}>Vé</th>
              <th className={`${th} text-right`}>Doanh thu</th>
              <th className={`${th} text-right`}>Phí sàn</th>
              <th className={`${th} text-right`}>Thực nhận</th>
              {onOpenEvent && <th className="w-8" aria-hidden />}
            </tr>
          </thead>
          <tbody>
            {data.byEvent.map((e) => (
              <tr key={e.eventId} onClick={onOpenEvent && (() => onOpenEvent(e.eventId))} className={cn('border-b border-line', onOpenEvent && 'group cursor-pointer hover:bg-ink/[0.03]')}>
                <td className={`${td} text-lg font-semibold`}>{e.rank ?? '—'}</td>
                <td className={`${td} font-semibold`}>
                  {onOpenEvent ? (
                    <button type="button" onClick={(ev) => (ev.stopPropagation(), onOpenEvent(e.eventId))} className="text-left underline-offset-4 group-hover:underline">
                      {e.title}
                    </button>
                  ) : (
                    e.title
                  )}
                  {e.orgName && <span className="mt-0.5 block text-xs font-normal text-muted">{e.orgName}</span>}
                </td>
                <td className={`${td} text-right tabular-nums`}>{e.tickets.toLocaleString('vi-VN')}</td>
                <td className={`${td} text-right tabular-nums`}>{formatVND(e.revenue)}</td>
                <td className={`${td} text-right tabular-nums text-muted`}>{formatVND(e.fee)}</td>
                <td className={`${td} text-right tabular-nums font-semibold`}>{formatVND(e.net)}</td>
                {onOpenEvent && (
                  <td className="pr-2 text-muted">
                    <ChevronRight className="size-4" />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
  const tiersPanel = data && (
    <Panel title="Theo hạng vé">
      <div className="overflow-x-auto">
        <table aria-label="Theo hạng vé" className="w-full min-w-[620px] text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Hạng vé</th>
              {!focusEvent && <th className={th}>Sự kiện</th>}
              <th className={`${th} text-right`}>Giá</th>
              <th className={`${th} w-48`}>Đã bán / sức chứa</th>
              <th className={`${th} text-right`}>Tỷ trọng</th>
              <th className={`${th} text-right`}>Doanh thu</th>
            </tr>
          </thead>
          <tbody>
            {data.byTier.map((r) => (
              <tr key={`${r.eventId}-${r.tierId}`} className="border-b border-line">
                <td className={`${td} font-semibold`}>{r.tierName}</td>
                {!focusEvent && <td className={`${td} text-muted`}>{r.eventTitle}</td>}
                <td className={`${td} text-right tabular-nums`}>{formatVND(r.price)}</td>
                <td className={td}>
                  <div className="flex items-center gap-2">
                    <Progress value={r.capacity ? (r.sold / r.capacity) * 100 : 0} className="h-3 flex-1" barClass="bg-ok" />
                    <span className="tabular-nums text-xs font-semibold">
                      {r.sold}/{r.capacity}
                    </span>
                  </div>
                </td>
                <td className={`${td} text-right tabular-nums text-xs`}>
                  {r.revenueShare != null ? `${r.revenueShare.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%` : '—'}
                  {r.fillRate != null && <span className="block text-muted">lấp {r.fillRate.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%</span>}
                </td>
                <td className={`${td} text-right tabular-nums font-semibold`}>{formatVND(r.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )

  return (
    <div className="space-y-6">
      {focusEvent && head?.(data?.byEvent.find((e) => e.eventId === focusEvent), !data && loading)}
      <div className="flex flex-col gap-3 rounded-sm border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={range === r.id}
              onClick={() => pickRange(r.id)}
              className={cn('press h-9 rounded-sm border border-line px-3.5 text-sm font-bold', range === r.id ? 'bg-ink text-bg' : 'bg-surface')}
            >
              {r.label}
            </button>
          ))}
          {range === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <input type="date" aria-label="Từ ngày" value={custom[0]} max={custom[1]} onChange={(e) => e.target.value && setCustom([e.target.value, custom[1]])} className={input} />
              <span className="text-sm font-semibold">đến</span>
              <input type="date" aria-label="Đến ngày" value={custom[1]} min={custom[0]} onChange={(e) => e.target.value && setCustom([custom[0], e.target.value])} className={input} />
            </div>
          )}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Toggle items={GROUPS} value={groupBy} onChange={setGroupBy} />
          {(scope !== 'admin' || events.length > 0) && (
            <select aria-label="Sự kiện" value={eventId} onChange={(e) => setEventId(e.target.value)} className={`${input} sm:ml-auto sm:max-w-xs`}>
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
      </div>

      {error && <p className="rounded-sm border border-danger bg-danger/10 px-4 py-3 text-sm font-semibold text-danger">{error}</p>}

      <div className={cn('grid gap-5 sm:grid-cols-2', scope === 'admin' ? 'xl:grid-cols-3' : 'xl:grid-cols-4')}>
        <StatCard eyebrow="Doanh thu" value={formatVND(t?.revenue ?? 0)} note={t?.discount ? `đã trừ giảm giá ${formatVND(t.discount)}` : 'tiền khách trả'} />
        <StatCard tone="tomato" eyebrow="Phí sàn" value={formatVND(t?.fee ?? 0)} note="5% doanh thu, tính theo từng sự kiện" />
        <StatCard tone="forest" eyebrow="Thực nhận" value={formatVND(t?.net ?? 0)} note="doanh thu − phí sàn" />
        <StatCard tone="cobalt" eyebrow="Vé bán" value={(t?.tickets ?? 0).toLocaleString('vi-VN')} note={`trong ${(t?.orders ?? 0).toLocaleString('vi-VN')} đơn đã thanh toán`} />
        {scope === 'admin' && (
          <>
            <StatCard eyebrow="Phí bán lại" value={formatVND(t?.resaleFee ?? 0)} note="5% giá vé bán lại, người bán lại trả" />
            <StatCard tone="tomato" eyebrow="Tổng phí sàn thu" value={formatVND((t?.fee ?? 0) + (t?.resaleFee ?? 0))} note="phí sàn + phí bán lại" />
          </>
        )}
      </div>
      {t?.refundedOrders > 0 && (
        <p className="text-sm text-muted">
          Không tính {t.refundedOrders} đơn đã hoàn · {formatVND(t.refundedAmount)} (theo ngày mua trong khoảng này)
        </p>
      )}

      {!data && loading ? (
        <p className="py-10 text-center text-sm text-muted">Đang tải…</p>
      ) : empty ? (
        <p className="rounded-sm border border-dashed border-line py-12 text-center text-sm text-muted">Chưa có doanh thu trong khoảng này</p>
      ) : (
        data && (
          <>
            {scope === 'admin' && !focusEvent && eventsPanel}
            {chartPanel}
            {focusEvent && tiersPanel}
            {periodPanel}
            {scope === 'organizer' && eventsPanel}
            {scope === 'organizer' && tiersPanel}
          </>
        )
      )}

      {scope === 'organizer' && <TopCustomers from={from} to={to} />}
    </div>
  )
}
