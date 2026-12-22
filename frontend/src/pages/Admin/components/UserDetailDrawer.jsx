import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useEscapeKey } from '@/hooks'
import { api } from '@/services/api'
import { Stamp } from '@/components/common/widgets'
import { OrderList, ROLE_LABEL, StatRow, fmtDate } from '@/pages/Profile/ProfilePage'
import { STATUS } from '@/utils/status'

const EVENT_STATUS = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Bị trả lại', cancelled: 'Đã huỷ' }

function Row({ label, children }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words font-semibold">{children ?? '—'}</dd>
    </>
  )
}

/** Quản trị · Hồ sơ đầy đủ một tài khoản (GET /admin/users/{id}): thông tin cá nhân, hoạt động mua vé, hồ sơ BTC, sự kiện, đơn gần đây */
export default function UserDetailDrawer({ userId, onClose }) {
  const [state, setState] = useState({ id: null, data: null, error: '' })
  useEscapeKey(onClose, true)

  useEffect(() => {
    let alive = true
    api(`/admin/users/${userId}`)
      .then((d) => alive && setState({ id: userId, data: d, error: '' }))
      .catch((e) => alive && setState({ id: userId, data: null, error: e.message }))
    return () => {
      alive = false
    }
  }, [userId])

  const d = state.id === userId ? state.data : null
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/50" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside role="dialog" aria-modal="true" aria-label="Hồ sơ người dùng" className="flex h-full w-full max-w-xl flex-col border-l border-line bg-bg">
        <div className="flex items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3">
          <h2 className="font-display text-xl font-medium">Hồ sơ người dùng</h2>
          <button type="button" aria-label="Đóng" onClick={onClose} className="grid size-9 place-items-center rounded-full border border-line hover:bg-bg">
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {state.error ? (
            <p className="text-sm font-semibold text-danger">{state.error}</p>
          ) : !d ? (
            <p className="py-10 text-center text-sm text-muted">Đang tải…</p>
          ) : (
            <>
              <section>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-2xl font-medium">{d.user.name}</p>
                  <Stamp tone="ink">{ROLE_LABEL[d.user.role] || d.user.role}</Stamp>
                  {d.user.locked && <Stamp tone="tomato">Đã khoá</Stamp>}
                </div>
                <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1.5 text-sm">
                  <Row label="Mã tài khoản">#{d.user.id}</Row>
                  <Row label="Email">{d.user.email}</Row>
                  <Row label="Số điện thoại">{d.user.phone}</Row>
                  <Row label="Ngày tham gia">{fmtDate(d.user.createdAt)}</Row>
                  {d.user.locked && <Row label="Khoá từ">{fmtDate(d.user.lockedAt)} — {d.user.lockedReason}</Row>}
                </dl>
              </section>

              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted">Hoạt động mua vé</h3>
                <StatRow stats={d.stats} />
              </section>

              {d.organizer && (
                <section>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted">Hồ sơ Ban tổ chức</h3>
                  <div className="rounded-sm border border-line bg-surface p-4">
                    <div className="flex gap-3">
                      {d.organizer.logoUrl && <img src={d.organizer.logoUrl} alt="" className="size-14 shrink-0 rounded-sm border border-line object-cover" />}
                      <div className="min-w-0">
                        <p className="font-display text-lg font-medium">{d.organizer.orgName}</p>
                        <p className="text-sm text-muted">{d.organizer.description || 'Chưa có giới thiệu.'}</p>
                      </div>
                    </div>
                    <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1.5 text-sm">
                      <Row label="Điện thoại BTC">{d.organizer.phone}</Row>
                      <Row label="Ngân hàng">{d.organizer.bankName}</Row>
                      <Row label="Chủ tài khoản">{d.organizer.bankAccountHolder}</Row>
                      <Row label="Số tài khoản">{d.organizer.bankAccountLast4 ? `•••• ${d.organizer.bankAccountLast4}` : null}</Row>
                      <Row label="Đăng ký BTC">{fmtDate(d.organizer.createdAt)}</Row>
                    </dl>
                    <Link to={`/ban-to-chuc/ho-so/${d.organizer.id}`} target="_blank" className="mt-3 inline-block text-sm font-semibold text-accent hover:underline">
                      Xem trang công khai →
                    </Link>
                  </div>
                  <h3 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-[0.1em] text-muted">Sự kiện đã tạo ({d.events.length})</h3>
                  {d.events.length ? (
                    <ul className="divide-y divide-line border-y border-line text-sm">
                      {d.events.map((e) => (
                        <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                          <span className="min-w-0 truncate">{e.title} <span className="text-xs text-muted">· {e.city}</span></span>
                          <Stamp tone={e.status === 'approved' ? 'forest' : e.status === 'pending' ? 'amber' : 'muted'}>
                            {EVENT_STATUS[e.status] || STATUS[e.status]?.label || e.status}
                          </Stamp>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">Chưa tạo sự kiện nào.</p>
                  )}
                </section>
              )}

              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted">Đơn hàng gần đây</h3>
                <OrderList orders={d.recentOrders} />
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  )
}
