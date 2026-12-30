import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import { STATUS } from '@/utils/status'
import { Panel, Stamp } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import CancelEventDialog from '@/pages/Organizer/components/CancelEventDialog'

const CANCELLABLE = ['pending', 'rejected', 'upcoming-sale', 'on-sale']

/** Danh sách Ban tổ chức (số sự kiện, doanh thu, phí sàn) → bấm một BTC để xem sự kiện của họ */
export default function OrganizersView({ renderEventActions, onPreview, refresh = 0 }) {
  const toast = useToast()
  const [cancelling, setCancelling] = useState(null)
  const [orgs, setOrgs] = useState(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState(null)
  const [events, setEvents] = useState(null)

  const loadOrgs = useCallback(
    () =>
      api('/admin/organizers')
        .then((d) => setOrgs(d.organizers))
        .catch((err) => setError(err.message)),
    [],
  )
  const loadEvents = useCallback(
    (org) =>
      api(`/admin/organizers/${org.userId}/events`)
        .then((d) => setEvents(d.events))
        .catch((err) => setError(err.message)),
    [],
  )

  useEffect(() => {
    loadOrgs()
  }, [loadOrgs, refresh])
  useEffect(() => {
    if (picked && refresh) loadEvents(picked)
  }, [refresh]) // eslint-disable-line react-hooks/exhaustive-deps

  const open = (org) => {
    setPicked(org)
    setEvents(null)
    loadEvents(org)
  }
  const closeCancel = () => {
    setCancelling(null)
    if (picked) loadEvents(picked) // 409/404: sự kiện có thể vừa đổi trạng thái
  }
  const afterCancel = (r) => {
    setCancelling(null)
    toast(`Đã gỡ sự kiện và hoàn tiền ${r.refundedOrders} đơn`)
    loadEvents(picked)
    loadOrgs()
  }

  if (error) return <p className="rounded-sm border border-danger bg-danger/10 px-4 py-3 text-sm font-semibold text-danger">{error}</p>
  if (!orgs) return <p className="py-10 text-center text-sm text-muted">Đang tải…</p>

  if (picked) {
    return (
      <Panel
        title={picked.orgName}
        action={
          <button type="button" onClick={() => setPicked(null)} className="press inline-flex h-9 items-center gap-1.5 rounded-sm border border-line bg-surface px-3 text-sm font-bold">
            <ArrowLeft className="size-4" /> Tất cả ban tổ chức
          </button>
        }
      >
        <p className="-mt-3 mb-5 text-sm text-muted">
          {picked.code} · {picked.email} · {picked.phone}
        </p>
        {!events ? (
          <p className="py-8 text-center text-sm text-muted">Đang tải…</p>
        ) : events.length === 0 ? (
          <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">Ban tổ chức này chưa có sự kiện nào.</p>
        ) : (
          <ul aria-label={`Sự kiện của ${picked.orgName}`} className="divide-y-2 divide-ink/10 border-y border-line">
            {events.map((e) => {
              const st = STATUS[e.phase] || { label: e.phase, tone: 'muted' }
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-3 py-4">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="truncate font-semibold">{e.title}</p>
                    <p className="text-xs text-muted">
                      {e.date} {e.startTime} · {e.venue} · {e.sold}/{e.capacity} vé
                    </p>
                  </div>
                  <span className="tabular-nums text-sm font-semibold">{formatVND(e.revenue)}</span>
                  <Stamp tone={st.tone}>{st.label}</Stamp>
                  {e.phase === 'cancelled' && e.cancelReason && (
                    <p className="w-full text-xs font-semibold text-danger">
                      {e.cancelledBy === 'admin' ? 'Sàn đã gỡ' : 'BTC đã huỷ'} · {e.cancelReason}
                    </p>
                  )}
                  {onPreview && (
                    <Button size="sm" variant="light" onClick={() => onPreview(e.id)}>
                      Xem hồ sơ
                    </Button>
                  )}
                  {CANCELLABLE.includes(e.phase) && (
                    <Button size="sm" variant="dangerLight" onClick={() => setCancelling(e)}>
                      Gỡ sự kiện
                    </Button>
                  )}
                  {renderEventActions?.(e)}
                </li>
              )
            })}
          </ul>
        )}
        {cancelling && (
          <CancelEventDialog
            scope="admin"
            event={cancelling}
            detail={{ money: { orders: cancelling.sold, revenue: cancelling.revenue, unit: 'vé' } }}
            onClose={closeCancel}
            onDone={afterCancel}
          />
        )}
      </Panel>
    )
  }

  return (
    <Panel title="Ban tổ chức trên sàn">
      {orgs.length === 0 ? (
        <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">Chưa có ban tổ chức nào.</p>
      ) : (
        <ul className="divide-y-2 divide-ink/10 border-y border-line">
          {orgs.map((o) => (
            <li key={o.userId}>
              <button type="button" onClick={() => open(o)} className="grid w-full gap-2 py-4 text-left transition-colors hover:bg-bg md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_auto_auto] md:items-center md:gap-4">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{o.orgName}</span>
                  <span className="block text-xs text-muted">
                    {o.code} · {o.email}
                  </span>
                </span>
                <span className="text-sm text-muted">
                  {o.events} sự kiện · {o.live} đang bán · {o.pending} chờ duyệt
                </span>
                <span className="tabular-nums text-sm md:text-right">
                  <span className="block font-bold">{formatVND(o.revenue)}</span>
                  <span className="block text-xs text-muted">phí sàn {formatVND(o.fee)}</span>
                </span>
                <span className="tabular-nums text-xs md:text-right">
                  <span className="block">Khả dụng {formatVND(o.available ?? 0)}</span>
                  <span className="block text-muted">Tạm giữ {formatVND(o.held ?? 0)}</span>
                  <span className="block text-muted">Chờ rút {formatVND(o.pendingWithdrawals ?? 0)}</span>
                </span>
                <ChevronRight className="hidden size-4 md:block" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
