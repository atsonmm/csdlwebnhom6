import { useEffect, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { api } from '@/services/api'
import { reviveEvent } from '@/utils/eventFormat'
import { formatVND } from '@/utils/format'
import { STATUS } from '@/utils/status'
import EventHero from '@/components/event/EventHero'
import { EventAbout, OrganizerInfo, TicketInfo } from '@/components/event/EventSections'
import { Stamp, Toggle } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { MapPreview } from '@/pages/Organizer/components/MapPricing'
import { ApproveWarnDialog, Checklist, DetailTab, OrganizerCard, PreviousRejection, RejectDialog } from '@/pages/Admin/components/ReviewParts'

const CANCELLABLE = ['pending', 'rejected', 'upcoming-sale', 'on-sale']
const TABS = [
  { id: 'detail', label: 'Hồ sơ chi tiết' },
  { id: 'audience', label: 'Xem như khán giả' },
]

/**
 * Màn duyệt hồ sơ của Admin (GET /admin/events/{id}): cột trái 2 tab (hồ sơ chi tiết | xem như khán giả),
 * cột phải cố định (lý do trả lại lần trước, kiểm tra tự động, hồ sơ BTC, hành động).
 * paused: đang mở hộp thoại khác đè lên (Gỡ sự kiện) → phím Esc chỉ đóng hộp thoại đó.
 * onReview(kind, reason) trả true nếu thành công; onCancel(summary) = Gỡ sự kiện.
 */
export default function EventPreview({ eventId, paused = false, onClose, onReview, onCancel }) {
  const toast = useToast()
  const [state, setState] = useState({ data: null, error: '' })
  const [tab, setTab] = useState('detail')
  const [dialog, setDialog] = useState(null) // 'approve-warn' | 'reject'
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    api(`/admin/events/${eventId}`)
      .then((d) => alive && setState({ data: d, error: '' }))
      .catch((err) => alive && setState({ data: null, error: err.message }))
    return () => {
      alive = false
    }
  }, [eventId])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && !dialog && !paused && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [busy, dialog, paused, onClose])

  const event = useMemo(() => (state.data ? reviveEvent(state.data.event) : null), [state.data])
  const summary = state.data?.summary
  const org = state.data?.organizer
  const review = state.data?.review
  const st = summary ? STATUS[summary.phase] || { label: summary.phase, tone: 'muted' } : null
  const prices = useMemo(() => Object.fromEntries((event?.tiers || []).map((t) => [t.group || t.id, t.price])), [event])
  const blocked = () => toast('Bản xem trước: không mua được vé')
  const fails = (review?.checklist || []).filter((i) => i.status === 'fail')
  const locked = Boolean(review?.organizerStats?.locked)

  const decide = async (kind, reason = '') => {
    setBusy(true)
    const ok = await onReview(kind, reason)
    setBusy(false)
    if (ok) onClose()
    else setDialog(null)
  }
  const approve = () => (fails.length ? setDialog('approve-warn') : decide('approve'))

  return (
    <div role="dialog" aria-modal="true" aria-label="Xem trước hồ sơ sự kiện" className="fixed inset-0 z-50 flex flex-col bg-bg">
      <div className="flex items-center gap-3 border-b border-line bg-dark px-4 py-2.5 text-bg">
        <p className="flex-1 text-xs font-semibold uppercase tracking-[0.1em]">{!summary || ['pending', 'rejected'].includes(summary.phase) ? 'Xem trước — chưa công khai' : 'Hồ sơ sự kiện'}</p>
        {st && <Stamp tone={st.tone}>{st.label}</Stamp>}
        <button type="button" aria-label="Đóng xem trước" onClick={onClose} disabled={busy} className="grid size-9 place-items-center rounded-full border border-line/60 hover:bg-bg/10">
          <X className="size-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-site px-4 py-6 sm:px-6">
          {state.error ? (
            <p className="rounded-sm border border-danger bg-danger/10 px-4 py-3 text-sm font-semibold text-danger">{state.error}</p>
          ) : !event ? (
            <p className="py-20 text-center text-sm text-muted">Đang tải hồ sơ…</p>
          ) : (
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="min-w-0 space-y-4">
                <div>
                  <h1 className="font-display text-3xl font-medium leading-tight tracking-tight">{event.title}</h1>
                  {summary && (
                    <p className="mt-1 text-xs text-muted">
                      Gửi {new Date(summary.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })} · {summary.sold}/{summary.capacity} vé · {formatVND(summary.revenue)}
                    </p>
                  )}
                </div>
                {summary?.phase === 'cancelled' && (
                  <p className="text-sm font-semibold text-danger">
                    {summary.cancelledBy === 'admin' ? 'Sàn đã gỡ' : 'BTC đã huỷ'} · {summary.cancelReason}
                  </p>
                )}
                {review?.detail && <Toggle items={TABS} value={tab} onChange={setTab} />}
                {tab === 'detail' && review?.detail ? (
                  <DetailTab d={review.detail} prices={prices} />
                ) : (
                  <div className="space-y-6">
                    {/* Xem như khán giả: chỉ để nhìn — inert chặn mọi cú bấm / phím Tab vào nút bên trong */}
                    <div inert className="select-none">
                      <EventHero event={event} onBuy={blocked} preview />
                    </div>
                    <div className="grid gap-6 xl:grid-cols-[1fr_minmax(0,1fr)]">
                      <div inert className="min-w-0 select-none space-y-6">
                        <EventAbout event={event} />
                        <TicketInfo event={event} onBuy={blocked} onSale={false} />
                        <OrganizerInfo event={event} preview />
                      </div>
                      {event.map && <MapPreview mapId={event.map} prices={prices} />}
                    </div>
                  </div>
                )}
              </div>

              <aside aria-label="Duyệt hồ sơ" className="space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto lg:pr-1">
                <PreviousRejection prev={review?.previousRejection} />
                {summary?.phase === 'rejected' && summary.rejectReason && !review?.previousRejection && <p className="text-sm font-semibold text-danger">Đã trả lại: {summary.rejectReason}</p>}
                {review && <Checklist items={review.checklist} duplicates={review.duplicateEvents} />}
                <OrganizerCard org={org} stats={review?.organizerStats} />
                {summary && (
                  <div className="space-y-2 rounded-sm border border-line bg-surface p-4">
                    {summary.phase === 'pending' && (
                      <>
                        {locked && <p className="text-xs font-semibold text-danger">Tài khoản Ban tổ chức đang bị khoá{review.organizerStats.lockedReason ? `: ${review.organizerStats.lockedReason}` : ''} — không thể duyệt.</p>}
                        <div className="flex gap-2">
                          <Button variant="accent" className="flex-1" disabled={busy || locked} onClick={approve}>
                            {busy && !dialog ? 'Đang duyệt…' : 'Đóng dấu duyệt'}
                          </Button>
                          <Button variant="dangerLight" className="flex-1" disabled={busy} onClick={() => setDialog('reject')}>
                            Trả lại
                          </Button>
                        </div>
                        {fails.length > 0 && !locked && <p className="text-xs text-muted">Còn {fails.length} mục chưa đạt — duyệt sẽ có bước xác nhận.</p>}
                      </>
                    )}
                    {CANCELLABLE.includes(summary.phase) && (
                      <Button variant="danger" className="w-full" disabled={busy} onClick={() => onCancel(summary)}>
                        Gỡ sự kiện
                      </Button>
                    )}
                  </div>
                )}
              </aside>
            </div>
          )}
        </div>
      </div>

      {dialog === 'approve-warn' && <ApproveWarnDialog fails={fails} busy={busy} onClose={() => setDialog(null)} onConfirm={() => decide('approve')} />}
      {dialog === 'reject' && <RejectDialog checklist={review?.checklist || []} busy={busy} onClose={() => setDialog(null)} onConfirm={(text) => decide('reject', text)} />}
    </div>
  )
}
