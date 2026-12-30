import { useState } from 'react'
import { AlertTriangle, Check, ChevronUp, Copy, ExternalLink, ZoomIn } from 'lucide-react'
import { api } from '@/services/api'
import { cn } from '@/utils/utils'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { ImageViewer } from '@/components/event/EventGallery'

const REASONS = ['Mã số thuế không khớp tên đơn vị', 'Tài khoản nhận tiền không đứng tên đơn vị', 'Giới thiệu đơn vị còn quá sơ sài', 'Không liên hệ được qua số điện thoại đã khai']
export const when = (iso) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

function CopyValue({ value, label }) {
  const toast = useToast()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      toast(`Đã chép ${label}`)
    } catch {
      toast('Trình duyệt không cho chép, hãy bôi đen để chép')
    }
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="tabular-nums">{value}</span>
      <button type="button" onClick={copy} aria-label={`Chép ${label}`} className="grid size-8 place-items-center rounded-sm text-muted hover:bg-ink/5 hover:text-ink">
        <Copy className="size-3.5" />
      </button>
    </span>
  )
}

function Facts({ title, rows }) {
  return (
    <section>
      <h4 className="border-b border-line pb-2 font-sans text-sm font-bold tracking-normal">{title}</h4>
      <dl className="mt-1">
        {rows.filter((r) => r[1]).map(([label, value]) => (
          <div key={label} className="grid min-h-10 grid-cols-[108px_minmax(0,1fr)] items-center gap-3 py-1 text-sm">
            <dt className="text-muted">{label}</dt>
            <dd className="font-medium break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Decision({ a, onDecided }) {
  const toast = useToast()
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const decide = async (decision) => {
    setBusy(true)
    setError('')
    try {
      await api(`/admin/organizer-applications/${a.id}/decide`, { method: 'POST', body: { decision, reason } })
      toast(decision === 'approve' ? `${a.orgName} đã là Ban tổ chức` : `Đã trả lại hồ sơ của ${a.orgName}`)
      onDecided()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      {rejecting ? (
        <>
          <p className="text-sm font-bold">Lý do trả lại</p>
          <div className="space-y-1.5">
            {REASONS.map((r) => (
              <button key={r} type="button" onClick={() => setReason(r)} className={cn('block min-h-10 w-full rounded-sm border px-3 py-2 text-left text-xs font-semibold', reason === r ? 'border-ink bg-ink text-bg' : 'border-line bg-surface hover:border-ink')}>
                {r}
              </button>
            ))}
          </div>
          <textarea aria-label="Lý do trả lại" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Hoặc viết lý do khác. Người đăng ký sẽ thấy nội dung này." className="h-24 w-full rounded-sm border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-accent" />
          <Button variant="danger" className="w-full" disabled={busy || reason.trim().length < 5} onClick={() => decide('reject')}>
            {busy ? 'Đang lưu…' : 'Xác nhận trả lại'}
          </Button>
          <Button variant="light" className="w-full" disabled={busy} onClick={() => setRejecting(false)}>
            Huỷ
          </Button>
        </>
      ) : (
        <>
          <Button variant="accent" className="w-full" disabled={busy} onClick={() => decide('approve')}>
            {busy ? 'Đang lưu…' : 'Duyệt hồ sơ'}
          </Button>
          <Button variant="light" className="w-full" disabled={busy} onClick={() => setRejecting(true)}>
            Trả lại…
          </Button>
          <p className="text-xs text-muted">Duyệt xong, tài khoản này tạo được sự kiện ngay. Kết quả được gửi qua email.</p>
        </>
      )}
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </div>
  )
}

/** Một hồ sơ mở ra để xét: bên trái là nội dung khai, bên phải là điểm cần xem và nút quyết định */
export default function ApplicationSheet({ a, onClose, onDecided }) {
  const [zoom, setZoom] = useState(false)
  const company = a.kind === 'company'
  const p = a.payout
  return (
    <article aria-label={`Hồ sơ ${a.orgName}`} className="overflow-hidden rounded-sm border border-line bg-surface lg:grid lg:grid-cols-[minmax(0,1fr)_304px]">
      <div className="min-w-0 space-y-7 p-5 sm:p-7">
        <header className="flex flex-col gap-5 sm:flex-row sm:items-start">
          {a.logoUrl ? (
            <button type="button" onClick={() => setZoom(true)} aria-label="Phóng to ảnh logo" className="group relative size-32 shrink-0 cursor-zoom-in overflow-hidden rounded-sm border border-line bg-bg">
              <img src={a.logoUrl} alt={`Logo ${a.orgName}`} className="size-full object-cover" />
              <span className="absolute right-1.5 bottom-1.5 grid size-8 place-items-center rounded-full bg-ink/80 text-bg group-hover:bg-accent">
                <ZoomIn className="size-4" />
              </span>
            </button>
          ) : (
            <span className="grid size-32 shrink-0 place-items-center rounded-sm border border-dashed border-line bg-bg text-xs text-muted">Chưa có logo</span>
          )}
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-3xl leading-tight font-medium tracking-tight break-words">{a.orgName}</h3>
            <p className="mt-1.5 text-sm text-muted">
              {company ? 'Doanh nghiệp / tổ chức' : 'Cá nhân'} · {a.categoryLabel}
            </p>
            <p className="mt-3 max-w-[65ch] text-sm leading-relaxed whitespace-pre-line">{a.description}</p>
            {a.website && (
              <a href={a.website} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-flex max-w-full items-center gap-1.5 text-sm font-semibold text-accent underline underline-offset-4">
                <span className="truncate">{a.website.replace(/^https?:\/\/(www\.)?|\/$/g, '')}</span>
                <ExternalLink className="size-3.5 shrink-0" />
              </a>
            )}
          </div>
        </header>
        <div className="grid gap-x-10 gap-y-7 xl:grid-cols-2">
          <Facts
            title="Người liên hệ"
            rows={[
              ['Đại diện', a.contactName],
              ['Chức vụ', a.contactTitle],
              ['Điện thoại', <a key="p" href={`tel:${a.phone}`} className="tabular-nums hover:underline">{a.phone}</a>],
              ['Email', <a key="e" href={`mailto:${a.email}`} className="hover:underline">{a.email}</a>],
              ['Địa chỉ', `${a.address}, ${a.provinceName}`],
            ]}
          />
          <Facts
            title={company ? 'Thuế và nhận tiền' : 'Nhận tiền'}
            rows={[
              ['Mã số thuế', a.taxCode && <CopyValue value={a.taxCode} label="mã số thuế" />],
              ['Ngân hàng', [p.bankName, p.branch].filter(Boolean).join(', ')],
              ['Số tài khoản', <CopyValue key="n" value={p.accountNumber} label="số tài khoản" />],
              ['Chủ tài khoản', p.accountHolder],
            ]}
          />
        </div>
      </div>

      <aside className="flex flex-col gap-6 border-t border-line bg-bg/60 p-5 sm:p-6 lg:border-t-0 lg:border-l">
        <div className="flex items-start justify-between gap-3 text-sm">
          <div>
            <p className="font-bold tabular-nums">{a.code}</p>
            <p className="text-xs text-muted">
              Gửi {when(a.createdAt)}
              {a.attempts > 1 && `, lần thứ ${a.attempts}`}
            </p>
          </div>
          <button type="button" onClick={onClose} className="-mt-1.5 -mr-2 inline-flex min-h-9 items-center gap-1 px-2 text-xs font-semibold text-muted hover:text-ink">
            Thu gọn <ChevronUp className="size-4" />
          </button>
        </div>
        {a.status === 'pending' &&
          (a.warnings.length ? (
            <ul aria-label="Điểm cần xem kỹ" className="space-y-2 rounded-sm bg-[#d9a400]/15 px-3.5 py-3 text-sm text-[#5f4600]">
              {a.warnings.map((w) => (
                <li key={w} className="flex gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {w}
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex gap-2 text-sm text-ok">
              <Check className="mt-0.5 size-4 shrink-0" /> Không trùng thông tin với đơn vị khác.
            </p>
          ))}
        {a.status === 'pending' && <Decision a={a} onDecided={onDecided} />}
        {a.status === 'approved' && <p className="text-sm font-semibold text-ok">Đã duyệt lúc {when(a.decidedAt)}</p>}
        {a.status === 'rejected' && (
          <p className="text-sm">
            <b className="text-danger">Đã trả lại lúc {when(a.decidedAt)}</b>
            <span className="mt-1 block">{a.rejectReason}</span>
          </p>
        )}
        <div className="border-t border-line pt-4 text-xs text-muted lg:mt-auto">
          <p>Tài khoản gửi hồ sơ</p>
          <p className="mt-1 font-semibold break-words text-ink">{a.account.name}</p>
          <p className="break-words">{a.account.email || a.account.phone}</p>
          <p>Tham gia {new Date(a.account.createdAt).toLocaleDateString('vi-VN')}</p>
        </div>
      </aside>
      {zoom && <ImageViewer images={[a.logoUrl]} at={0} onMove={() => {}} onClose={() => setZoom(false)} title={a.orgName} />}
    </article>
  )
}
