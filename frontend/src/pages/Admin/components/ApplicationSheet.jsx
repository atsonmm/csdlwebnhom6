import { useState } from 'react'
import { AlertTriangle, Check, ChevronUp, Copy, ExternalLink, Phone, ZoomIn } from 'lucide-react'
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
        {rows.map(([label, value, empty = 'Không khai']) => (
          <div key={label} className="grid min-h-10 grid-cols-[108px_minmax(0,1fr)] items-center gap-3 py-1 text-sm">
            <dt className="text-muted">{label}</dt>
            <dd className="min-w-0 font-medium break-words">{value || <span className="font-normal text-muted">{empty}</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Decision({ a, onDecided }) {
  const toast = useToast()
  const [rejecting, setRejecting] = useState(false)
  const [approving, setApproving] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const decide = async (decision) => {
    setBusy(true)
    setError('')
    try {
      await api(`/admin/organizer-applications/${a.id}/decide`, { method: 'POST', body: { decision, reason, version: a.version } })
      toast(decision === 'approve' ? `${a.orgName} đã là Ban tổ chức` : `Đã trả lại hồ sơ của ${a.orgName}`)
      onDecided()
    } catch (err) {
      if (err.status === 409 || err.status === 404) {
        toast(err.message) // Quản trị khác vừa xử lý, tài khoản vừa bị khoá, hoặc khách vừa sửa hồ sơ → tải lại danh sách
        onDecided()
      } else setError(err.message)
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
      ) : approving ? (
        <div role="alertdialog" aria-label="Xác nhận duyệt hồ sơ" className="space-y-3">
          <p className="text-sm font-bold">Duyệt {a.orgName} thành Ban tổ chức?</p>
          <p className="text-sm">
            Tài khoản này tạo được sự kiện ngay. Tiền rút sẽ chuyển về {a.payout.bankName}, chủ tài khoản {a.payout.accountHolder}.
          </p>
          {a.warnings.length > 0 && <p className="text-sm font-semibold text-[#5f4600]">Còn {a.warnings.length} điểm cần xem kỹ ở trên.</p>}
          <Button variant="accent" className="w-full" autoFocus disabled={busy} onClick={() => decide('approve')}>
            {busy ? 'Đang lưu…' : 'Xác nhận duyệt'}
          </Button>
          <Button variant="light" className="w-full" disabled={busy} onClick={() => setApproving(false)}>
            Xem lại
          </Button>
        </div>
      ) : (
        <>
          <Button variant="accent" className="w-full" onClick={() => setApproving(true)}>
            Duyệt hồ sơ
          </Button>
          <Button variant="dangerLight" className="w-full" disabled={busy} onClick={() => setRejecting(true)}>
            Trả lại…
          </Button>
          <p className="text-xs text-muted">Người đăng ký nhận kết quả qua email.</p>
        </>
      )}
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </div>
  )
}

const STATUS = {
  pending: ['Chờ duyệt', 'border-[#a87900] text-[#7a5a00]'],
  approved: ['Đã duyệt', 'border-ok text-ok'],
  rejected: ['Đã trả lại', 'border-danger text-danger'],
}
function StatusTag({ status }) {
  const [label, tone] = STATUS[status]
  return <span className={cn('inline-block shrink-0 rounded-sm border px-2 py-0.5 text-xs font-bold', tone)}>{label}</span>
}

/** Sàn đã tự đối chiếu gì (đạt / cần xem) và việc Admin phải tự làm, kèm nút mở ngay */
function Review({ a }) {
  const link = 'inline-flex min-h-9 items-center gap-1.5 font-semibold text-accent underline underline-offset-4'
  return (
    <div className="space-y-5 text-sm">
      <section>
        <h4 className="font-sans text-sm font-bold tracking-normal">Đã tự đối chiếu</h4>
        <ul aria-label="Đã tự đối chiếu" className="mt-2.5 space-y-2">
          {a.checks.map((x) => (
            <li key={x.text} className={cn('flex gap-2', !x.ok && 'rounded-sm bg-[#d9a400]/15 px-2.5 py-2 font-semibold text-[#5f4600]')}>
              {x.ok ? <Check aria-label="Đạt" className="mt-0.5 size-4 shrink-0 text-ok" /> : <AlertTriangle aria-label="Cần xem kỹ" className="mt-0.5 size-4 shrink-0" />}
              {x.text}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h4 className="font-sans text-sm font-bold tracking-normal">Cần bạn tự kiểm tra</h4>
        <ul className="mt-1.5">
          <li>
            <a href={`tel:${a.phone}`} className={link}>
              <Phone className="size-3.5" /> Gọi người đại diện
            </a>
          </li>
          {a.taxCode && (
            <li>
              <a href="https://tracuunnt.gdt.gov.vn/" target="_blank" rel="noopener noreferrer" className={link}>
                <ExternalLink className="size-3.5" /> Tra mã số thuế
              </a>
            </li>
          )}
          {a.kind === 'company' && <li className="py-1.5">Chủ tài khoản “{a.payout.accountHolder}” có đúng là đơn vị này không.</li>}
          <li>
            {a.website ? (
              <a href={a.website} target="_blank" rel="noopener noreferrer nofollow" className={link}>
                <ExternalLink className="size-3.5" /> Mở trang của đơn vị
              </a>
            ) : (
              <span className="text-muted">Đơn vị không khai website hay mạng xã hội.</span>
            )}
          </li>
        </ul>
      </section>
    </div>
  )
}

function History({ a }) {
  return (
    <section>
      <h4 className="border-b border-line pb-2 font-sans text-sm font-bold tracking-normal">Lịch sử nộp hồ sơ</h4>
      <ol aria-label="Lịch sử nộp hồ sơ" className="divide-y divide-line">
        {a.history.map((h) => (
          <li key={h.id} className="grid gap-x-5 gap-y-1 py-3 text-sm sm:grid-cols-[84px_minmax(0,1fr)_auto] sm:items-start">
            <span className="font-semibold tabular-nums">{h.code}</span>
            <span className="min-w-0">
              Gửi {when(h.createdAt)}
              {h.decidedAt && `, ${h.status === 'approved' ? 'duyệt' : 'trả lại'} ${when(h.decidedAt)}`}
              {h.decidedBy && ` bởi ${h.decidedBy}`}
              {h.rejectReason && <span className="mt-0.5 block break-words text-muted">Lý do: {h.rejectReason}</span>}
            </span>
            <span>
              <StatusTag status={h.status} />
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Một hồ sơ mở ra để xét: bên trái là toàn bộ nội dung khai, bên phải là phần đối chiếu và nút quyết định */
export default function ApplicationSheet({ a, onClose, onDecided }) {
  const [zoom, setZoom] = useState(false)
  const company = a.kind === 'company'
  const p = a.payout
  return (
    <article aria-label={`Hồ sơ ${a.orgName}`} className="overflow-hidden rounded-sm border border-line bg-surface">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3 text-sm sm:px-7">
        <p className="font-bold tabular-nums">{a.code}</p>
        <StatusTag status={a.status} />
        <p className="text-muted">
          Gửi {when(a.createdAt)}, {a.attempts > 1 ? `lần thứ ${a.attempts}` : 'lần đầu'}
          {a.editedAt && `, sửa lúc ${when(a.editedAt)}`}
        </p>
        <button type="button" onClick={onClose} className="-mr-2 ml-auto inline-flex min-h-11 items-center gap-1 px-2 text-sm font-semibold text-muted hover:text-ink">
          Thu gọn <ChevronUp className="size-4" />
        </button>
      </header>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-8 p-5 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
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
              <p className="mt-3 max-w-[70ch] text-sm leading-relaxed break-words whitespace-pre-line">{a.description}</p>
            </div>
          </div>
          <div className="grid gap-x-10 gap-y-8 xl:grid-cols-2">
            <Facts
              title="Đơn vị"
              rows={[
                ['Loại hình', company ? 'Doanh nghiệp / tổ chức' : 'Cá nhân'],
                ['Lĩnh vực', a.categoryLabel],
                ['Mã số thuế', a.taxCode && <CopyValue value={a.taxCode} label="mã số thuế" />, 'Cá nhân, không yêu cầu'],
                [
                  'Website',
                  a.website && (
                    <a href={a.website} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-accent underline underline-offset-4">
                      {a.website.replace(/^https?:\/\/(www\.)?|\/$/g, '')}
                    </a>
                  ),
                ],
              ]}
            />
            <Facts
              title="Người đại diện"
              rows={[
                ['Họ tên', a.contactName],
                ['Chức vụ', a.contactTitle],
                ['Điện thoại', <CopyValue key="p" value={a.phone} label="số điện thoại" />],
                ['Email', <a key="e" href={`mailto:${a.email}`} className="hover:underline">{a.email}</a>],
                ['Địa chỉ', `${a.address}, ${a.provinceName}`],
              ]}
            />
            <Facts
              title="Tài khoản nhận tiền"
              rows={[
                ['Ngân hàng', p.bankName],
                ['Chi nhánh', p.branch],
                ['Số tài khoản', <CopyValue key="n" value={p.accountNumber} label="số tài khoản" />],
                ['Chủ tài khoản', p.accountHolder],
              ]}
            />
            <Facts
              title="Tài khoản TicketNow gửi hồ sơ"
              rows={[
                ['Tên', a.account.name],
                ['Đăng nhập', a.account.email || a.account.phone],
                ['Google', a.account.google && 'Đã liên kết', 'Chưa liên kết'],
                ['Tham gia', new Date(a.account.createdAt).toLocaleDateString('vi-VN')],
              ]}
            />
          </div>
          <History a={a} />
        </div>

        <aside aria-label="Xét duyệt" className="space-y-6 border-t border-line bg-bg/60 p-5 sm:p-6 lg:border-t-0 lg:border-l">
          {a.status === 'pending' ? (
            <>
              <Review a={a} />
              <div className="border-t border-line pt-5">
                <Decision a={a} onDecided={onDecided} />
              </div>
            </>
          ) : (
            <div className="space-y-2 text-sm">
              <p className={cn('font-bold', a.status === 'approved' ? 'text-ok' : 'text-danger')}>
                {a.status === 'approved' ? 'Đã duyệt' : 'Đã trả lại'} lúc {when(a.decidedAt)}
              </p>
              {a.rejectReason && <p className="break-words">{a.rejectReason}</p>}
            </div>
          )}
        </aside>
      </div>
      {zoom && <ImageViewer images={[a.logoUrl]} at={0} onMove={() => {}} onClose={() => setZoom(false)} title={a.orgName} />}
    </article>
  )
}
