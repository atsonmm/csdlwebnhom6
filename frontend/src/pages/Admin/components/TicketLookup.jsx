import { useState } from 'react'
import { Search } from 'lucide-react'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import { orderStatus } from '@/utils/status'
import { Panel, Stamp } from '@/components/common/widgets'
import Button from '@/components/common/Button'

const pad = (n) => String(n).padStart(2, '0')
const when = (iso) => {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
}
/** Giống checkin.normalize_code của máy chủ: bỏ khoảng trắng, viết hoa, thêm gạch giữa */
const normalize = (raw) => {
  const s = raw.replace(/\s+/g, '').toUpperCase()
  return s.length === 8 && !s.includes('-') ? `${s.slice(0, 4)}-${s.slice(4)}` : s
}

/** Admin tra cứu một mã vé bất kỳ — chỉ xem, không soát */
export default function TicketLookup({ onShowOrder }) {
  const [code, setCode] = useState('')
  const [found, setFound] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    const c = normalize(code)
    if (!c) return
    setBusy(true)
    setError('')
    try {
      setFound(await api(`/admin/tickets/${encodeURIComponent(c)}`))
    } catch (err) {
      setFound(null)
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const st = found && orderStatus(found.order.status)
  const state = !found
    ? null
    : found.order.status !== 'paid'
      ? found.order.status === 'refunded'
        ? 'Đơn đã hoàn'
        : 'Đơn đã huỷ'
      : found.ticket.transferredAt
        ? `Đã chuyển nhượng lúc ${when(found.ticket.transferredAt)}, mã này hết hiệu lực`
        : found.ticket.checkedInAt
        ? `Đã soát lúc ${when(found.ticket.checkedInAt)}`
        : found.ticket.listed
        ? 'Đang đăng bán lại, chưa vào cổng được'
        : 'Chưa soát'

  return (
    <Panel title="Tra mã vé">
      <form onSubmit={submit} className="flex gap-3">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            aria-label="Tra mã vé"
            placeholder="Mã check-in, vd. K7QF-29XM"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            className="h-10 w-full rounded-sm border border-line bg-surface pl-9 pr-3 tabular-nums text-sm uppercase outline-none focus:border-accent"
          />
        </label>
        <Button type="submit" variant="dark" size="sm" className="h-10" disabled={busy}>
          Tra cứu
        </Button>
      </form>

      {error && <p className="mt-4 rounded-sm border border-danger bg-danger/10 px-4 py-3 text-sm font-semibold text-danger">{error}</p>}

      {found && (
        <section aria-label="Kết quả tra mã vé" className="mt-5 space-y-3 rounded-sm border border-line bg-bg p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-lg font-semibold tracking-[0.1em] uppercase">{found.ticket.code}</p>
            <span className={found.order.status !== 'paid' || found.ticket.transferredAt || found.ticket.listed ? 'font-bold text-danger' : found.ticket.checkedInAt ? 'font-bold text-accent' : 'font-bold text-ok'}>{state}</span>
          </div>
          <p className="text-sm">
            <b>{found.ticket.tierName}</b>
            {found.ticket.seat && ` · ${found.ticket.seat}`} · {found.event.title}
            <span className="text-muted"> · {found.event.orgName ?? 'Sàn TicketNow'}</span>
          </p>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="tabular-nums font-semibold">{found.order.id}</span>
            <span>
              {found.order.buyerName} · {found.order.buyerEmail}
            </span>
            <span className="tabular-nums font-semibold">{formatVND(found.order.total)}</span>
            <Stamp tone={st.tone}>{st.label}</Stamp>
          </div>
          {onShowOrder && (
            <Button variant="light" size="sm" onClick={() => onShowOrder(found.order.id, found.event.id)}>
              Xem đơn trong sổ
            </Button>
          )}
        </section>
      )}
    </Panel>
  )
}
