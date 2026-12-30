import { useState } from 'react'
import { useApiQuery } from '@/hooks/useOrgOrders'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import { Panel, Stamp, Toggle } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { fmtTime } from '@/pages/Organizer/components/WithdrawalsView'

const FLAGS = [
  { id: 'low', label: 'Giá thấp bất thường' },
  { id: 'all', label: 'Tất cả' },
]
const STATUS_LABEL = { listed: 'Đang bán', sold: 'Đã bán', cancelled: 'Đã gỡ' }
const FLAG_LABEL = { low_price: 'Giá < 50% giá gốc', new_seller: 'Người bán mới (<24 giờ)' }

/** Một tin bán lại: Gỡ tin (lý do 5–300 ký tự) — POST /admin/resale-listings/{id}/remove */
function ListingRow({ l, onDone }) {
  const toast = useToast()
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const remove = async () => {
    setBusy(true)
    setError('')
    try {
      await api(`/admin/resale-listings/${l.id}/remove`, { method: 'POST', body: { reason: reason.trim() } })
      toast(`Đã gỡ tin ${l.id}, vé được mở khoá cho người bán`)
      onDone()
    } catch (err) {
      if (err.status === 409 || err.status === 404) {
        toast(err.message)
        onDone()
      } else setError(err.message)
    }
    setBusy(false)
  }

  const pct = l.facePrice ? Math.round((l.price / l.facePrice) * 100) : null
  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <p className="truncate font-semibold">
            {l.id} · {l.eventTitle}
          </p>
          <p className="text-xs text-muted">
            {l.tierName} · {l.qty} vé · <span className="tabular-nums font-semibold text-ink">{formatVND(l.price)}</span>
            {pct != null && ` (${pct}% giá gốc ${formatVND(l.facePrice)})`} · {l.sellerName} · {fmtTime(l.createdAt)}
          </p>
          {l.flags.length > 0 && (
            <p className="mt-1 flex flex-wrap gap-1.5">
              {l.flags.map((f) => (
                <Stamp key={f} tone="tomato">
                  {FLAG_LABEL[f] || f}
                </Stamp>
              ))}
            </p>
          )}
        </div>
        <span className="text-xs font-semibold text-muted">{STATUS_LABEL[l.status] || l.status}</span>
        {l.status === 'listed' && !asking && (
          <Button size="sm" variant="light" className="text-danger" onClick={() => setAsking(true)}>
            Gỡ tin
          </Button>
        )}
      </div>
      {asking && (
        <div className="flex flex-wrap gap-2">
          <input
            autoFocus
            aria-label="Lý do gỡ tin"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            placeholder="Lý do gỡ (5–300 ký tự, ghi vào nhật ký)"
            className="h-9 min-w-0 flex-1 basis-56 rounded-sm border border-line bg-white px-3 text-sm outline-none focus:border-accent"
          />
          <Button size="sm" variant="danger" disabled={busy || reason.trim().length < 5} onClick={remove}>
            Xác nhận gỡ
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setAsking(false)}>
            Huỷ
          </Button>
        </div>
      )}
      {error && <p className="text-sm font-semibold text-danger">{error}</p>}
    </li>
  )
}

/** Admin · Tin bán lại: tin giá bất thường / người bán mới, gỡ tin vi phạm */
export default function ResaleListingsView({ onChanged }) {
  const [flag, setFlag] = useState('low')
  const { data, error, loading, reload } = useApiQuery('/admin/resale-listings', { flag, status: 'listed' })
  const list = data?.listings || []
  const done = () => {
    reload()
    onChanged?.()
  }

  return (
    <Panel title="Tin bán lại đang mở" action={<Toggle items={FLAGS} value={flag} onChange={setFlag} />}>
      {error ? (
        <div className="space-y-3 text-center">
          <p className="text-sm font-semibold text-danger">{error}</p>
          <Button variant="light" size="sm" onClick={reload}>
            Thử lại
          </Button>
        </div>
      ) : !data && loading ? (
        <p className="py-8 text-center text-sm text-muted">Đang tải…</p>
      ) : !list.length ? (
        <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">
          {flag === 'low' ? 'Không có tin nào giá thấp bất thường.' : 'Chưa có tin bán lại nào đang mở.'}
        </p>
      ) : (
        <ul aria-label="Tin bán lại" className="divide-y-2 divide-ink/10 border-y border-line">
          {list.map((l) => (
            <ListingRow key={`${l.id}-${l.status}`} l={l} onDone={done} />
          ))}
        </ul>
      )}
    </Panel>
  )
}
