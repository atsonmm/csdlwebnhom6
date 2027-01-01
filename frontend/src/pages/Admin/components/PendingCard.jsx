import { useState } from 'react'
import Button from '@/components/common/Button'
import { categories } from '@/constants/navigation'
import { cn } from '@/utils/utils'

const money = (n) => Math.round(n).toLocaleString('vi-VN')
const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.floor(m / 60)} giờ trước` : `${Math.floor(m / 1440)} ngày trước`
}

/* ==================== Hồ sơ chờ đóng dấu ==================== */
export default function PendingCard({ item, canApprove, onDecide, onPreview }) {
  const [stamped, setStamped] = useState(null)
  const [checking, setChecking] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const cat = categories.find((c) => c.id === item.category)

  const decide = async (kind) => {
    if (kind === 'approve' && canApprove) {
      setChecking(true)
      const ok = await canApprove(item)
      setChecking(false)
      if (!ok) return
    }
    setStamped(kind)
    const ok = await onDecide(item, kind, reason)
    if (!ok) setStamped(null)
  }

  return (
    <li className="relative pt-3">
      <span aria-hidden className="absolute left-0 top-0 h-4 w-24 rounded-t-sm border border-b-0 border-line bg-accent" />
      <div className="relative overflow-hidden rounded-sm rounded-tl-none border border-line bg-surface p-5">
        <h2 className="text-lg font-medium">{item.title}</h2>
        <p className="text-sm text-muted">
          {item.orgName} · gửi {ago(item.createdAt)}
        </p>
        <p className="mt-2 text-xs text-muted">
          {cat?.label} · {item.date ? item.date.split('-').reverse().join('/') : 'Chưa có suất diễn'} {item.startTime} · {item.venue}, {item.city} · {money(item.capacity)} vé từ {money(item.minPrice)} ₫
        </p>
        {rejecting ? (
          <div className="mt-4 space-y-2">
            <input
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              placeholder="Lý do trả lại (BTC sẽ thấy)…"
              className="h-10 w-full rounded-sm border border-line bg-white px-3 text-sm outline-none focus:border-accent"
            />
            <div className="flex gap-2">
              <button type="button" disabled={!!stamped} onClick={() => decide('reject')} className="press rounded-sm border border-line bg-danger px-4 py-2 text-sm font-bold text-bg">
                Xác nhận trả lại
              </button>
              <button type="button" onClick={() => setRejecting(false)} className="rounded-sm px-3 py-2 text-sm font-semibold text-muted hover:text-ink">
                Huỷ
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="accent" disabled={!!stamped || checking} onClick={() => decide('approve')}>
              {checking ? 'Đang kiểm tra…' : 'Đóng dấu duyệt'}
            </Button>
            <Button size="sm" variant="light" onClick={() => onPreview(item.id)}>
              Xem hồ sơ
            </Button>
            <Button size="sm" variant="dangerLight" disabled={!!stamped} onClick={() => setRejecting(true)}>
              Trả lại
            </Button>
          </div>
        )}
        {stamped && (
          <span
            className={cn(
              'pointer-events-none absolute right-6 top-1/2 -translate-y-1/2 animate-pop rounded-sm border bg-surface/80 px-4 py-2 text-xl font-semibold uppercase tracking-[0.1em]',
              stamped === 'approve' ? 'border-ok text-ok' : 'border-danger text-danger',
            )}
          >
            {stamped === 'approve' ? 'Đã duyệt' : 'Trả lại'}
          </span>
        )}
      </div>
    </li>
  )
}

