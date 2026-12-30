import { useState } from 'react'
import { useApiQuery } from '@/hooks/useOrgOrders'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import { Panel, Stamp, Toggle } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import QrCode from '@/components/booking/QrCode'
import { CopyRow } from '@/components/booking/PaymentGateway'
import { fmtTime, withdrawStatus } from '@/pages/Organizer/components/WithdrawalsView'

const FILTERS = [
  { id: 'pending', label: 'Chờ xử lý' },
  { id: 'paid', label: 'Đã chuyển' },
  { id: 'rejected', label: 'Từ chối' },
  { id: 'all', label: 'Tất cả' },
]

/** Chuyển khoản cho Ban tổ chức: quét QR (điền sẵn tài khoản, số tiền, nội dung) rồi bấm một nút, không phải gõ gì */
function Transfer({ w, busy, onPaid, onClose }) {
  const { qr, memo } = w.transfer
  return (
    <section aria-label={`Chuyển tiền ${w.code}`} className="grid gap-5 rounded-sm border border-line bg-bg p-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-7 sm:p-6">
      {qr && <QrCode value={qr} size={220} label={`Mã QR chuyển khoản ${w.code}`} className="justify-self-center" />}
      <div className={`min-w-0 space-y-4 ${qr ? '' : 'sm:col-span-2'}`}>
        <div>
          <p className="font-display text-3xl font-medium tabular-nums">{formatVND(w.amount)}</p>
          <p className="mt-1 font-semibold">{w.accountName}</p>
          <p className="text-sm tabular-nums text-muted">
            {w.bankName} · {w.accountNo}
          </p>
        </div>
        <p className="text-sm">
          {qr ? 'Quét mã bằng ứng dụng ngân hàng, mọi thông tin đã điền sẵn. Chuyển xong thì bấm nút bên dưới.' : `Chưa tạo được mã QR cho “${w.bankName}”. Hãy chuyển theo thông tin dưới đây, xong thì bấm nút.`}
        </p>
        <details open={!qr} className="text-sm">
          <summary className="cursor-pointer py-1 font-semibold underline underline-offset-4">Không quét được? Sao chép thông tin</summary>
          <dl className="mt-1">
            <CopyRow label="Số tài khoản" value={w.accountNo} />
            <CopyRow label="Số tiền" value={w.amount} />
            <CopyRow label="Nội dung" value={memo} />
          </dl>
        </details>
        <div className="flex flex-wrap gap-2">
          <Button variant="accent" size="lg" disabled={busy} onClick={onPaid}>
            {busy ? 'Đang lưu…' : `Tôi đã chuyển ${formatVND(w.amount)}`}
          </Button>
          <Button variant="light" size="lg" disabled={busy} onClick={onClose}>
            Để sau
          </Button>
        </div>
      </div>
    </section>
  )
}

function Row({ w, onDone, base, who }) {
  const toast = useToast()
  const [rejecting, setRejecting] = useState(false)
  const [paying, setPaying] = useState(false) // chỉ yêu cầu của BTC (có w.transfer); bán lại vé vẫn một chạm
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const st = withdrawStatus(w.status)

  const decide = async (decision) => {
    setBusy(true)
    setError('')
    try {
      await api(`${base}/${w.id}/decide`, { method: 'POST', body: decision === 'paid' ? { decision } : { decision, note: note.trim() } })
      toast(decision === 'paid' ? `Đã đánh dấu chuyển ${formatVND(w.amount)} cho ${who}` : `Đã từ chối yêu cầu của ${who}`)
      onDone()
    } catch (err) {
      if (err.status === 409 || err.status === 404) {
        toast(err.message)
        onDone()
      } else setError(err.message)
      setBusy(false)
    }
  }

  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-semibold">
            {who} · <span className="tabular-nums">{formatVND(w.amount)}</span>
            {w.code && <span className="ml-2 text-sm font-medium text-muted">{w.code}</span>}
          </p>
          <p className="text-xs text-muted">
            {w.bankName} · STK {w.accountNo} · {w.accountName} · gửi {fmtTime(w.createdAt)}
            {w.processedAt && ` · xử lý ${fmtTime(w.processedAt)}`}
          </p>
          {w.status === 'pending' && <p className="text-xs text-muted">{w.orgAvailable !== undefined ? 'Số dư còn lại của BTC sau yêu cầu này' : 'Khả dụng hiện tại'}: {formatVND(w.orgAvailable ?? w.userAvailable)}</p>}
          {w.code && w.status === 'paid' && w.note && <p className="text-xs">Mã giao dịch: <b className="break-all">{w.note}</b></p>}
          {w.status === 'pending' && w.covered === false && <p className="text-sm font-semibold text-danger">Không đủ số dư: có đơn đã hoàn tiền sau khi gửi yêu cầu. Kiểm tra trước khi chuyển.</p>}
          {w.status === 'rejected' && w.note && <p className="text-xs font-semibold text-danger">Lý do: {w.note}</p>}
        </div>
        <Stamp tone={st.tone}>{st.label}</Stamp>
        {w.status === 'pending' && !rejecting && !paying && (
          <div className="flex gap-2">
            <Button size="sm" variant="light" className="text-ok" disabled={busy} onClick={() => (w.transfer ? setPaying(true) : decide('paid'))}>
              {busy ? 'Đang lưu…' : w.transfer ? 'Chuyển tiền' : 'Đã chuyển'}
            </Button>
            <Button size="sm" variant="light" disabled={busy} onClick={() => setRejecting(true)}>
              Từ chối
            </Button>
          </div>
        )}
      </div>
      {paying && <Transfer w={w} busy={busy} onPaid={() => decide('paid')} onClose={() => setPaying(false)} />}
      {rejecting && (
        <div className="flex flex-wrap gap-2">
          <input
            autoFocus
            aria-label="Lý do từ chối"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            placeholder="Lý do từ chối (3–300 ký tự, người nhận sẽ thấy)"
            className="h-9 min-w-0 flex-1 basis-56 rounded-sm border border-line bg-white px-3 text-sm outline-none focus:border-accent"
          />
          <Button size="sm" variant="danger" disabled={busy || note.trim().length < 3} onClick={() => decide('rejected')}>
            Xác nhận từ chối
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setRejecting(false)}>
            Huỷ
          </Button>
        </div>
      )}
      {error && <p className="text-sm font-semibold text-danger">{error}</p>}
    </li>
  )
}

/** Admin · Tài chính & rút tiền: GET /admin/withdrawals?status=… + duyệt từng yêu cầu */
const SCOPES = [
  { id: 'org', label: 'Ban tổ chức' },
  { id: 'resale', label: 'Bán lại vé' },
]

export default function FinanceView({ onChanged }) {
  const [status, setStatus] = useState('pending')
  const [scope, setScope] = useState('org') // org: tiền BTC · resale: tiền người bán vé lại (escrow)
  const base = scope === 'org' ? '/admin/withdrawals' : '/admin/resale-withdrawals'
  const { data, error, loading, reload } = useApiQuery(base, { status })
  const list = data?.withdrawals || []
  const done = () => {
    reload()
    onChanged?.()
  }

  return (
    <Panel
      title="Yêu cầu rút tiền"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Toggle items={SCOPES} value={scope} onChange={setScope} />
          <Toggle items={FILTERS} value={status} onChange={setStatus} />
        </div>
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
      ) : !list.length ? (
        <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">
          {status === 'pending' ? 'Không có yêu cầu nào chờ xử lý.' : 'Không có yêu cầu nào.'}
        </p>
      ) : (
        <ul aria-label="Yêu cầu rút tiền" className="divide-y-2 divide-ink/10 border-y border-line">
          {list.map((w) => (
            <Row key={`${scope}-${w.id}-${w.status}`} w={w} onDone={done} base={base} who={w.orgName ?? w.userName} />
          ))}
        </ul>
      )}
    </Panel>
  )
}
