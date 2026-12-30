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

/** Chuyển khoản cho Ban tổ chức: quét QR (điền sẵn tài khoản, số tiền, nội dung) rồi nhập mã giao dịch ngân hàng */
function Transfer({ w, busy, onPaid, onClose }) {
  const [ref, setRef] = useState('')
  return (
    <form
      aria-label={`Chuyển tiền ${w.code}`}
      className="grid gap-5 rounded-sm border border-line bg-bg p-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:p-5"
      onSubmit={(e) => {
        e.preventDefault()
        onPaid(ref.trim())
      }}
    >
      {w.transfer.qr ? (
        <div className="justify-self-center text-center">
          <QrCode value={w.transfer.qr} size={190} label={`Mã QR chuyển khoản ${w.code}`} />
          <p className="mt-2 text-xs text-muted">Quét bằng ứng dụng ngân hàng</p>
        </div>
      ) : (
        <p className="max-w-[190px] text-sm text-muted">Không tạo được mã QR cho “{w.bankName}”. Hãy chuyển khoản theo thông tin bên cạnh.</p>
      )}
      <div className="min-w-0 space-y-4">
        <dl>
          <CopyRow label="Ngân hàng" value={w.bankName} />
          <CopyRow label="Số tài khoản" value={w.accountNo} />
          <CopyRow label="Chủ tài khoản" value={w.accountName} />
          <CopyRow label="Số tiền" value={w.amount} />
          <CopyRow label="Nội dung" value={w.transfer.memo} />
        </dl>
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">Mã giao dịch ngân hàng</span>
          <input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={40} autoComplete="off" placeholder="FT26364…" className="h-11 w-full rounded-sm border border-line bg-white px-3 text-sm uppercase outline-none focus:border-accent" />
          <span className="mt-1 block text-xs text-muted">Có trong biên lai chuyển khoản. Ban tổ chức cũng thấy mã này để đối chiếu.</span>
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="light" disabled={busy} onClick={onClose}>
            Đóng
          </Button>
          <Button type="submit" variant="accent" disabled={busy || ref.trim().length < 4}>
            {busy ? 'Đang lưu…' : 'Xác nhận đã chuyển'}
          </Button>
        </div>
      </div>
    </form>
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

  const decide = async (decision, ref) => {
    setBusy(true)
    setError('')
    try {
      await api(`${base}/${w.id}/decide`, { method: 'POST', body: decision === 'paid' ? { decision, ...(ref ? { note: ref } : {}) } : { decision, note: note.trim() } })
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
      {paying && <Transfer w={w} busy={busy} onPaid={(ref) => decide('paid', ref)} onClose={() => setPaying(false)} />}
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
