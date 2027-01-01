import { useState } from 'react'
import { useApiQuery } from '@/hooks/useOrgOrders'
import { api } from '@/services/api'
import { Panel, Stamp, Toggle } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { useDebounced } from '@/pages/Organizer/components/OrdersView'
import { fmtTime } from '@/pages/Organizer/components/WithdrawalsView'
import UserDetailDrawer from './UserDetailDrawer'

const ROLES = [
  { id: '', label: 'Tất cả' },
  { id: 'customer', label: 'Khách' },
  { id: 'organizer', label: 'Ban tổ chức' },
  { id: 'admin', label: 'Quản trị' },
]
const ROLE_LABEL = { customer: 'Khách', organizer: 'Ban tổ chức', admin: 'Quản trị' }

/** Một tài khoản: Khoá (hỏi lý do 5–300 ký tự) / Mở khoá — POST /admin/users/{id}/lock */
function UserRow({ u, onDone, onView }) {
  const toast = useToast()
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const send = async (locked) => {
    setBusy(true)
    setError('')
    try {
      await api(`/admin/users/${u.id}/lock`, { method: 'POST', body: locked ? { locked, reason: reason.trim() } : { locked } })
      toast(locked ? `Đã khoá tài khoản ${u.email || u.phone}` : `Đã mở khoá ${u.email || u.phone}`)
      setAsking(false)
      setReason('')
      onDone()
    } catch (err) {
      if (err.status === 409) {
        toast(err.message)
        onDone()
      } else setError(err.message)
    }
    setBusy(false)
  }

  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <p className="truncate font-semibold">
            {u.name}
            {u.orgName && <span className="font-normal text-muted"> · {u.orgName}</span>}
          </p>
          <p className="text-xs break-words text-muted">
            {u.email || u.phone} · {ROLE_LABEL[u.role] || u.role} · tham gia {fmtTime(u.createdAt)}
          </p>
          {u.locked && u.lockedReason && <p className="text-xs font-semibold text-danger">Lý do khoá: {u.lockedReason}</p>}
        </div>
        {u.locked && <Stamp tone="tomato">Đã khoá</Stamp>}
        <Button size="sm" variant="outline" onClick={() => onView(u.id)}>
          Xem hồ sơ
        </Button>
        {u.role !== 'admin' &&
          (u.locked ? (
            <Button size="sm" variant="light" disabled={busy} onClick={() => send(false)}>
              {busy ? 'Đang lưu…' : 'Mở khoá'}
            </Button>
          ) : (
            !asking && (
              <Button size="sm" variant="light" className="text-danger" onClick={() => setAsking(true)}>
                Khoá
              </Button>
            )
          ))}
      </div>
      {asking && (
        <div className="flex flex-wrap gap-2">
          <input
            autoFocus
            aria-label="Lý do khoá"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            placeholder="Lý do khoá (5–300 ký tự, ghi vào nhật ký)"
            className="h-9 min-w-0 flex-1 basis-56 rounded-sm border border-line bg-white px-3 text-sm outline-none focus:border-accent"
          />
          <Button size="sm" variant="danger" disabled={busy || reason.trim().length < 5} onClick={() => send(true)}>
            Xác nhận khoá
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

/** Admin · Người dùng: tìm + lọc vai trò / trạng thái, khoá và mở khoá tài khoản */
export default function UsersView() {
  const [q, setQ] = useState('')
  const search = useDebounced(q.trim())
  const [role, setRole] = useState('')
  const [page, setPage] = useState(1)
  const [viewing, setViewing] = useState(null) // id tài khoản đang xem hồ sơ
  const { data, error, loading, reload } = useApiQuery('/admin/users', { q: search, role, page })
  const users = data?.users || []
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1

  return (
    <Panel
      title="Người dùng"
      action={
        <Toggle
          items={ROLES}
          value={role}
          onChange={(v) => {
            setRole(v)
            setPage(1)
          }}
        />
      }
    >
      <input
        type="search"
        aria-label="Tìm người dùng"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setPage(1)
        }}
        placeholder="Tìm theo tên, email hoặc số điện thoại…"
        className="mb-3 h-11 w-full rounded-sm border border-line bg-white px-3.5 text-sm outline-none focus:border-accent"
      />
      {error ? (
        <div className="space-y-3 text-center">
          <p className="text-sm font-semibold text-danger">{error}</p>
          <Button variant="light" size="sm" onClick={reload}>
            Thử lại
          </Button>
        </div>
      ) : !data && loading ? (
        <p className="py-8 text-center text-sm text-muted">Đang tải…</p>
      ) : !users.length ? (
        <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">Không có tài khoản nào khớp.</p>
      ) : (
        <>
          <ul aria-label="Danh sách người dùng" className="divide-y-2 divide-ink/10 border-y border-line">
            {users.map((u) => (
              <UserRow key={`${u.id}-${u.locked}`} u={u} onDone={reload} onView={setViewing} />
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between text-xs text-muted">
            <span>
              {data.total} tài khoản · trang {data.page}/{pages}
            </span>
            <span className="flex gap-2">
              <Button size="sm" variant="light" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Trước
              </Button>
              <Button size="sm" variant="light" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Sau
              </Button>
            </span>
          </div>
        </>
      )}
      {viewing != null && <UserDetailDrawer userId={viewing} onClose={() => setViewing(null)} />}
    </Panel>
  )
}
