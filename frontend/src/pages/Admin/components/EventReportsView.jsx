import { useEffect, useState } from 'react'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { Panel, Stamp } from '@/components/common/widgets'
import { REPORT_REASONS } from '@/constants/eventReports'
import { fmtTime } from '@/pages/Organizer/components/WithdrawalsView'
import { api } from '@/services/api'

const REASON = Object.fromEntries(REPORT_REASONS.map((r) => [r.id, r.label]))

/** Một sự kiện bị báo cáo: các lý do, mở xem sự kiện (gỡ ở đó), đánh dấu đã xử lý */
function ReportedEvent({ item, onPreview, onDone }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const resolve = async () => {
    setBusy(true)
    try {
      await api(`/admin/event-reports/${item.eventId}/resolve`, { method: 'POST', body: { upTo: item.upTo } })
      toast(`Đã xử lý báo cáo về “${item.title}”`)
      onDone()
    } catch (err) {
      toast(err.message)
      if (err.status === 409) onDone() // Quản trị khác vừa xử lý
    }
    setBusy(false)
  }
  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-semibold">{item.title}</p>
          <p className="text-xs text-muted">
            {item.orgName || 'TicketNow'} · {item.reports.length} báo cáo
          </p>
        </div>
        {item.status === 'cancelled' && <Stamp tone="muted">Đã gỡ / huỷ</Stamp>}
        <Button size="sm" variant="light" onClick={() => onPreview(item.eventId)}>
          Xem sự kiện
        </Button>
        <Button size="sm" variant="dark" disabled={busy} onClick={resolve}>
          Đã xử lý
        </Button>
      </div>
      <ul className="max-h-72 space-y-2 overflow-y-auto">
        {item.reports.map((r) => (
          <li key={r.id} className="border-l-2 border-line pl-3 text-sm">
            <b>{REASON[r.reason] || r.reason}</b>
            {r.detail && <p className="whitespace-pre-line break-words">{r.detail}</p>}
            <p className="text-xs text-muted">
              {r.reporterName}
              {r.reporterEmail && ` (${r.reporterEmail})`} · {fmtTime(r.createdAt)}
            </p>
          </li>
        ))}
      </ul>
    </li>
  )
}

/** Admin · Sự kiện bị báo cáo. query = useApiQuery('/admin/event-reports') của trang cha (dùng chung cho huy hiệu số lượng) */
export default function EventReportsView({ query, onPreview }) {
  const { data, error, reload } = query
  useEffect(() => { reload() }, [reload]) // mở tab là lấy danh sách mới nhất
  return (
    <Panel title="Sự kiện bị báo cáo">
      {error ? (
        <div className="space-y-3 text-center">
          <p role="alert" className="text-sm font-semibold text-danger">{error}</p>
          <Button variant="light" size="sm" onClick={reload}>
            Thử lại
          </Button>
        </div>
      ) : !data ? (
        <p className="py-8 text-center text-sm text-muted">Đang tải…</p>
      ) : !data.events.length ? (
        <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">Không có báo cáo nào chờ xử lý.</p>
      ) : (
        <ul aria-label="Sự kiện bị báo cáo" className="divide-y divide-line border-y border-line">
          {data.events.map((e) => (
            <ReportedEvent key={e.eventId} item={e} onPreview={onPreview} onDone={reload} />
          ))}
        </ul>
      )}
    </Panel>
  )
}
