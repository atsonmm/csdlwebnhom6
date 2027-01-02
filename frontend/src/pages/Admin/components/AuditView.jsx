import { useState } from 'react'
import { useApiQuery } from '@/hooks/useOrgOrders'
import { Panel } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import { fmtTime } from '@/pages/Organizer/components/WithdrawalsView'

export const AUDIT_ACTIONS = {
  event_approve: 'Duyệt sự kiện',
  event_reject: 'Trả lại hồ sơ',
  event_cancel: 'Huỷ sự kiện',
  withdraw_paid: 'Chuyển tiền BTC',
  withdraw_reject: 'Từ chối rút (BTC)',
  resale_withdraw_paid: 'Chuyển tiền bán lại',
  resale_withdraw_reject: 'Từ chối rút (bán lại)',
  user_lock: 'Khoá tài khoản',
  user_unlock: 'Mở khoá tài khoản',
  listing_remove: 'Gỡ tin bán lại',
  organizer_approve: 'Duyệt Ban tổ chức',
  organizer_reject: 'Trả lại đăng ký BTC',
  money_refund: 'Hoàn tiền chuyển khoản',
  money_ignore: 'Bỏ qua khoản chuyển',
  report_resolve: 'Xử lý báo cáo',
  totp_enable: 'Bật xác thực 2 lớp',
  totp_disable: 'Tắt xác thực 2 lớp',
  order_refund: 'Hoàn tiền đơn',
  order_refund_reject: 'Từ chối hoàn tiền',
}
const DANGER = new Set(['event_cancel', 'user_lock', 'listing_remove', 'event_reject', 'withdraw_reject', 'resale_withdraw_reject', 'organizer_reject', 'totp_disable', 'order_refund_reject'])

/** Vài dòng mới nhất cho cột phải của Bàn làm việc */
export function AuditFeed({ onMore, refresh }) {
  const { data, error } = useApiQuery('/admin/audit', { page: 1, r: refresh })
  const items = (data?.items || []).slice(0, 5)
  return (
    <section aria-label="Nhật ký thao tác" className="border-t border-line pt-5">
      <h2 className="mb-3 text-xs font-semibold tracking-[0.1em] text-muted uppercase">Nhật ký thao tác</h2>
      {error ? (
        <p className="text-sm text-danger">{error}</p>
      ) : !data ? (
        <p className="text-sm text-muted">Đang tải…</p>
      ) : !items.length ? (
        <p className="text-sm text-muted">Chưa có thao tác nào.</p>
      ) : (
        <ul className="space-y-3 text-[13px] leading-snug">
          {items.map((a) => (
            <li key={a.id}>
              <span className="tabular-nums text-muted">{fmtTime(a.createdAt)}</span>{' '}
              {a.adminName || 'Admin'} · <b className={DANGER.has(a.action) ? 'font-semibold text-danger' : 'font-semibold'}>{AUDIT_ACTIONS[a.action]}</b>
              <span className="block text-muted">{a.summary}</span>
            </li>
          ))}
        </ul>
      )}
      <Button size="sm" variant="light" className="mt-4" onClick={onMore}>
        Xem toàn bộ nhật ký
      </Button>
    </section>
  )
}

/** Admin · Nhật ký thao tác: GET /admin/audit (lọc theo loại, 20 dòng / trang) */
export default function AuditView() {
  const [action, setAction] = useState('')
  const [page, setPage] = useState(1)
  const { data, error, loading, reload } = useApiQuery('/admin/audit', { action, page })
  const items = data?.items || []
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1

  return (
    <Panel
      title="Nhật ký thao tác của quản trị"
      action={
        <select
          aria-label="Lọc theo loại thao tác"
          value={action}
          onChange={(e) => {
            setAction(e.target.value)
            setPage(1)
          }}
          className="h-9 rounded-sm border border-line bg-surface px-3 text-sm font-semibold"
        >
          <option value="">Mọi thao tác</option>
          {Object.entries(AUDIT_ACTIONS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      }
    >
      {error ? (
        <div className="space-y-3 text-center">
          <p className="text-sm font-semibold text-danger">{error}</p>
          <Button variant="light" size="sm" onClick={reload}>
            Thử lại
          </Button>
        </div>
      ) : !data && loading ? (
        <p className="py-8 text-center text-sm text-muted">Đang tải…</p>
      ) : !items.length ? (
        <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">Chưa có thao tác nào.</p>
      ) : (
        <>
          <ul aria-label="Nhật ký" className="divide-y divide-ink/10 border-y border-line">
            {items.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-3">
                <span className="w-32 text-xs tabular-nums text-muted">{fmtTime(a.createdAt)}</span>
                <b className={`w-44 text-sm ${DANGER.has(a.action) ? 'text-danger' : ''}`}>{AUDIT_ACTIONS[a.action] || a.action}</b>
                <span className="min-w-0 flex-1 text-sm">{a.summary}</span>
                <span className="text-xs text-muted">{a.adminName || 'Admin đã xoá'}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between text-xs text-muted">
            <span>
              {data.total} thao tác · trang {data.page}/{pages}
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
    </Panel>
  )
}
