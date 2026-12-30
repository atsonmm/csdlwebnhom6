import { useEffect, useState } from 'react'
import { AlertTriangle, ChevronRight, Search } from 'lucide-react'
import { useApiQuery } from '@/hooks/useOrgOrders'
import Button from '@/components/common/Button'
import { Toggle } from '@/components/common/widgets'
import ApplicationSheet, { when } from './ApplicationSheet'

const EMPTY = { pending: 'Không còn hồ sơ nào chờ duyệt.', approved: 'Chưa duyệt hồ sơ nào.', rejected: 'Chưa trả lại hồ sơ nào.' }
/** Dòng thu gọn trong danh sách; bấm để mở hồ sơ */
function Row({ a, onOpen }) {
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-4 rounded-sm border border-line bg-surface p-4 text-left transition hover:border-ink">
      {a.logoUrl ? (
        <img src={a.logoUrl} alt="" className="size-14 shrink-0 rounded-sm border border-line object-cover" />
      ) : (
        <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-sm border border-line bg-bg font-display text-xl">{a.orgName[0].toUpperCase()}</span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{a.orgName}</span>
        <span className="mt-0.5 block truncate text-sm text-muted">
          {a.kind === 'company' ? 'Doanh nghiệp' : 'Cá nhân'} · {a.categoryLabel} · {a.contactName}
        </span>
        <span className="mt-0.5 block text-xs text-muted">Gửi {when(a.createdAt)}</span>
      </span>
      {a.warnings.length > 0 && (
        <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[#7a5a00]">
          <AlertTriangle className="size-4" /> {a.warnings.length} <span className="hidden sm:inline">điểm cần xem</span>
        </span>
      )}
      <ChevronRight className="size-5 shrink-0 text-muted" />
    </button>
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
            <li key={a.id}>
              {opened === a.id ? (
                <ApplicationSheet
                  a={a}
                  onClose={() => setOpenId(0)}
                  onDecided={() => {
                    setOpenId(null)
                    reload()
                    onChanged()
                  }}
                />
              ) : (
                <Row a={a} onOpen={() => setOpenId(a.id)} />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-sm border border-dashed border-line p-6 text-center text-sm text-muted">{q ? 'Không có hồ sơ khớp tìm kiếm.' : EMPTY[status]}</p>
      )}
    </section>
  )
}
