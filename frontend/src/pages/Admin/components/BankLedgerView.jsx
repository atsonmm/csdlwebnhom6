import { useEffect, useState } from 'react'
import { useApiQuery } from '@/hooks/useOrgOrders'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import { Panel, Stamp, Toggle } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { fmtTime } from '@/pages/Organizer/components/WithdrawalsView'

const FILTERS = [
  { id: 'open', label: 'Cần xử lý' },
  { id: 'done', label: 'Đã xử lý' },
  { id: 'matched', label: 'Đã ra vé' },
  { id: 'all', label: 'Tất cả' },
]
const EMPTY = { open: 'Không có khoản tiền nào cần xử lý.', done: 'Chưa xử lý khoản nào.', matched: 'Chưa có khoản nào ra vé.', all: 'Chưa có giao dịch nào.' }
/** Vì sao tiền về mà không ra vé */
const WHY = {
  matched: 'Đã ra vé',
  short: 'Chuyển thiếu tiền',
  late: 'Tiền về khi đơn đã hết hạn',
  duplicate: 'Chuyển thêm cho đơn đã trả',
  unknown: 'Nội dung không có mã đơn',
}
const RESOLVED = { refunded: 'Đã hoàn tiền', ignored: 'Đã bỏ qua' }

function Row({ tx, onDone }) {
  const toast = useToast()
  const [mode, setMode] = useState(null) // 'refunded' | 'ignored': đang nhập ghi chú
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const open = tx.status !== 'matched' && !tx.resolution

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await api(`/admin/bank-transactions/${tx.id}/resolve`, { method: 'POST', body: { resolution: mode, note: note.trim() } })
      toast(mode === 'refunded' ? `Đã ghi nhận hoàn ${formatVND(tx.amount)}` : `Đã bỏ qua khoản ${formatVND(tx.amount)}`)
      onDone()
    } catch (err) {
      setBusy(false)
      if (err.status === 409 || err.status === 404) {
        toast(err.message)
        onDone()
      } else setError(err.message)
    }
  }

  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <p className="font-semibold">
            <span className="tabular-nums">{formatVND(tx.amount)}</span> · {WHY[tx.status]}
          </p>
          <p className="text-xs text-muted">
            {fmtTime(tx.receivedAt)}
            {tx.orderId && ` · đơn ${tx.orderId}`}
            {tx.reference && ` · mã GD ${tx.reference}`}
          </p>
          {tx.buyer && <p className="text-xs text-muted">Khách: {[tx.buyer.name, tx.buyer.email, tx.buyer.phone].filter(Boolean).join(' · ')}</p>}
          <p className="break-words text-xs text-muted">Nội dung: {tx.content || '(trống)'}</p>
          {tx.resolution && (
            <p className="text-xs font-semibold">
              {tx.note} · {tx.resolvedBy || 'Admin'}, {fmtTime(tx.resolvedAt)}
            </p>
          )}
        </div>
        {!open && <Stamp tone="forest">{RESOLVED[tx.resolution] || 'Đã ra vé'}</Stamp>}
        {open && !mode && (
          <div className="flex gap-2">
            <Button size="sm" variant="light" className="text-ok" onClick={() => setMode('refunded')}>
              Đã hoàn tiền…
            </Button>
            <Button size="sm" variant="light" onClick={() => setMode('ignored')}>
              Bỏ qua…
            </Button>
          </div>
        )}
      </div>
      {mode && (
        <div className="flex flex-wrap gap-2">
          <input
            autoFocus
            aria-label="Ghi chú xử lý"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            placeholder={mode === 'refunded' ? 'Đã hoàn vào đâu, mã giao dịch hoàn (3–300 ký tự)' : 'Vì sao bỏ qua (3–300 ký tự)'}
            className="h-9 min-w-0 flex-1 basis-56 rounded-sm border border-line bg-white px-3 text-sm outline-none focus:border-accent"
          />
          <Button size="sm" variant="accent" disabled={busy || note.trim().length < 3} onClick={save}>
            {busy ? 'Đang lưu…' : mode === 'refunded' ? 'Xác nhận đã hoàn' : 'Xác nhận bỏ qua'}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setMode(null)}>
            Huỷ
          </Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </li>
  )
}

/** Admin · Tiền · Đối soát: tiền SePay báo về mà không ra vé (GET /admin/bank-transactions). Hoàn tiền làm tay ở app ngân hàng, đây chỉ ghi nhận */
export default function BankLedgerView({ onChanged }) {
  const [status, setStatus] = useState('open')
  const [page, setPage] = useState(1)
  const { data, error, loading, reload } = useApiQuery('/admin/bank-transactions', { status, page })
  const items = data?.items || []
  const pages = Math.max(1, Math.ceil((data?.total || 0) / (data?.pageSize || 20)))
  // Xử lý xong khoản cuối của trang cuối: lùi về trang còn dữ liệu, không báo nhầm là hết việc
  useEffect(() => {
    if (!loading && data && page > pages) setPage(pages)
  }, [loading, data, page, pages])
  const done = () => {
    reload()
    onChanged?.()
  }

  return (
    <Panel
      title="Đối soát chuyển khoản"
      action={<Toggle items={FILTERS} value={status} onChange={(id) => { setStatus(id); setPage(1) }} />}
    >
      <p className="mb-4 text-sm text-muted">
        Tiền khách chuyển vào tài khoản nhưng hệ thống không ra vé. Web không tự chuyển tiền: hãy hoàn cho khách bằng app ngân hàng trước, rồi đánh dấu ở đây.
        {data?.openCount > 0 && <b className="text-danger"> Đang chờ xử lý: {data.openCount} khoản, {formatVND(data.openAmount)}.</b>}
      </p>
      {error ? (
        <div className="space-y-3 text-center">
          <p className="text-sm font-semibold text-danger">{error}</p>
          <Button variant="light" size="sm" onClick={reload}>
            Thử lại
          </Button>
        </div>
      ) : loading && (!data || data.page !== page) ? (
        <p className="py-8 text-center text-sm text-muted">Đang tải…</p>
      ) : !items.length && page > pages ? null : !items.length ? (
        <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">{EMPTY[status]}</p>
      ) : (
        <ul aria-label="Giao dịch chuyển khoản" className="divide-y divide-line border-y border-line">
          {items.map((tx) => (
            <Row key={`${tx.id}-${tx.resolution}`} tx={tx} onDone={done} />
          ))}
        </ul>
      )}
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm">
          <Button size="sm" variant="light" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</Button>
          <span className="tabular-nums">{page} / {pages}</span>
          <Button size="sm" variant="light" disabled={page >= pages} onClick={() => setPage(page + 1)}>Sau</Button>
        </div>
      )}
    </Panel>
  )
}
