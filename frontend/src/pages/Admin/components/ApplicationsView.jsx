import { useEffect, useState } from 'react'
import { AlertTriangle, ChevronDown, ChevronUp, Search } from 'lucide-react'
import { useApiQuery } from '@/hooks/useOrgOrders'
import { api } from '@/services/api'
import { cn } from '@/utils/utils'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { Toggle } from '@/components/common/widgets'
import ApplicationSummary from '@/pages/Organizer/signup/ApplicationSummary'

const REASONS = ['Mã số thuế không khớp tên đơn vị', 'Tài khoản nhận tiền không đứng tên đơn vị', 'Giới thiệu đơn vị còn quá sơ sài', 'Không liên hệ được qua số điện thoại đã khai']
const EMPTY = { pending: 'Không còn hồ sơ nào chờ duyệt.', approved: 'Chưa duyệt hồ sơ nào.', rejected: 'Chưa trả lại hồ sơ nào.' }
const when = (iso) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

function Application({ a, open, onToggle, onDecided }) {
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
    <li className="rounded-sm border border-line bg-surface">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-ink/[0.025]">
        {a.logoUrl ? (
          <img src={a.logoUrl} alt="" className="size-11 shrink-0 rounded-sm border border-line object-contain" />
        ) : (
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-sm border border-line bg-bg font-display text-lg">{a.orgName[0].toUpperCase()}</span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{a.orgName}</span>
          <span className="block truncate text-xs text-muted">
            {a.code} · {a.kind === 'company' ? 'Doanh nghiệp' : 'Cá nhân'} · {a.categoryLabel} · gửi {when(a.createdAt)}
            {a.attempts > 1 && ` · lần gửi thứ ${a.attempts}`}
          </span>
        </span>
        {a.warnings.length > 0 && (
          <span className="hidden shrink-0 items-center gap-1.5 text-xs font-semibold text-[#7a5a00] sm:flex">
            <AlertTriangle className="size-4" /> {a.warnings.length} điểm cần xem
          </span>
        )}
        {open ? <ChevronUp className="size-5 shrink-0 text-muted" /> : <ChevronDown className="size-5 shrink-0 text-muted" />}
      </button>
      {open && (
        <div className="space-y-5 border-t border-line p-5">
          {a.warnings.length > 0 && (
            <ul aria-label="Điểm cần xem kỹ" className="space-y-1.5 rounded-sm bg-[#d9a400]/15 px-4 py-3 text-sm font-medium text-[#5f4600]">
              {a.warnings.map((w) => (
                <li key={w} className="flex gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {w}
                </li>
              ))}
            </ul>
          )}
          {a.rejectReason && <p className="text-sm font-semibold text-danger">Lý do trả lại: {a.rejectReason}</p>}
          <ApplicationSummary a={a} />
          <p className="border-t border-line pt-4 text-xs text-muted">
            Tài khoản gửi: {a.account.name} · {a.account.email || a.account.phone} · tạo ngày {new Date(a.account.createdAt).toLocaleDateString('vi-VN')}
            {a.decidedAt && ` · xử lý lúc ${when(a.decidedAt)}`}
          </p>
          {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
          {a.status === 'pending' &&
            (rejecting ? (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {REASONS.map((r) => (
                    <button key={r} type="button" onClick={() => setReason(r)} className={cn('min-h-9 rounded-sm border px-3 text-xs font-semibold', reason === r ? 'border-ink bg-ink text-bg' : 'border-line hover:border-ink')}>
                      {r}
                    </button>
                  ))}
                </div>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-bold">Lý do trả lại (người đăng ký sẽ thấy)</span>
                  <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className="h-20 w-full rounded-sm border border-line bg-white px-3.5 py-2.5 text-sm outline-none focus:border-accent" />
                </label>
                <div className="flex flex-wrap gap-3">
                  <Button variant="danger" disabled={busy || reason.trim().length < 5} onClick={() => decide('reject')}>
                    Xác nhận trả lại
                  </Button>
                  <Button variant="light" disabled={busy} onClick={() => setRejecting(false)}>
                    Huỷ
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-3">
                <Button variant="accent" disabled={busy} onClick={() => decide('approve')}>
                  {busy ? 'Đang lưu…' : 'Duyệt hồ sơ'}
                </Button>
                <Button variant="light" disabled={busy} onClick={() => setRejecting(true)}>
                  Trả lại…
                </Button>
              </div>
            ))}
        </div>
      )}
    </li>
  )
}

/** Hồ sơ đăng ký Ban tổ chức: đang chờ (gửi trước xem trước) / đã duyệt / đã trả lại */
export default function ApplicationsView({ onChanged }) {
  const [status, setStatus] = useState('pending')
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState(null)
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300)
    return () => clearTimeout(t)
  }, [text])
  const { data, error, reload } = useApiQuery('/admin/organizer-applications', { status, q })
  const rows = data?.applications.filter((a) => a.status === status) || []
  const opened = openId ?? (rows.length === 1 ? rows[0].id : null)

  return (
    <section aria-label="Hồ sơ đăng ký Ban tổ chức" className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Toggle
          items={[
            { id: 'pending', label: `Chờ duyệt${data ? ` (${data.pending})` : ''}` },
            { id: 'approved', label: 'Đã duyệt' },
            { id: 'rejected', label: 'Đã trả lại' },
          ]}
          value={status}
          onChange={(id) => {
            setStatus(id)
            setOpenId(null)
          }}
        />
        <label className="relative block w-full sm:ml-auto sm:w-72">
          <span className="sr-only">Tìm hồ sơ</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Tên, email, điện thoại, mã số thuế" className="h-11 w-full rounded-sm border border-line bg-surface pr-3 pl-10 text-sm outline-none focus:border-accent" />
        </label>
      </div>
      {error ? (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-danger">{error}</p>
          <Button variant="light" size="sm" onClick={reload}>
            Thử lại
          </Button>
        </div>
      ) : !data ? (
        <p className="text-sm text-muted">Đang tải…</p>
      ) : rows.length ? (
        <ul className="space-y-3">
          {rows.map((a) => (
            <Application
              key={a.id}
              a={a}
              open={opened === a.id}
              onToggle={() => setOpenId(opened === a.id ? 0 : a.id)}
              onDecided={() => {
                setOpenId(null)
                reload()
                onChanged()
              }}
            />
          ))}
        </ul>
      ) : (
        <p className="rounded-sm border border-dashed border-line p-6 text-center text-sm text-muted">{q ? 'Không có hồ sơ khớp tìm kiếm.' : EMPTY[status]}</p>
      )}
    </section>
  )
}
