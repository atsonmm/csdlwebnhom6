import { useState } from 'react'
import { useApiQuery } from '@/hooks/useOrgOrders'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import { Panel, Stamp, Toggle } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { REFUND_REASONS } from '@/constants/refunds'
import QrCode from '@/components/booking/QrCode'
import { CopyRow } from '@/components/booking/PaymentGateway'
import { fmtTime, withdrawStatus } from '@/pages/Organizer/components/WithdrawalsView'

const FILTERS = [
  { id: 'pending', label: 'Chờ xử lý' },
  { id: 'paid', label: 'Đã chuyển' },
  { id: 'rejected', label: 'Từ chối' },
  { id: 'all', label: 'Tất cả' },
]
const REFUND_FILTERS = FILTERS.map((f) => (f.id === 'paid' ? { ...f, label: 'Đã hoàn' } : f))
const REFUND_STATUS = { paid: { label: 'Đã hoàn', tone: 'forest' }, cancelled: { label: 'Đã rút lại', tone: 'muted' } }

/** Đối chiếu số dư: các dòng cộng trừ ra đúng số còn lại sau khi chuyển */
function BalanceCheck({ w }) {
  const b = w.orgBalance ?? { ...w.userBalance, settledNet: w.userBalance.settled }
  const others = b.pending - w.amount
  const left = b.settledNet - b.paid - b.pending
  const rows = [
    [w.orgBalance ? 'Đã quyết toán (đã trừ phí sàn)' : 'Tiền bán lại đã giải ngân (đã trừ phí)', b.settledNet],
    ['Đã chuyển trước đó', 0 - b.paid],
    ...(others > 0 ? [['Yêu cầu khác đang chờ', -others]] : []),
    ['Phiếu chi này', -w.amount],
  ]
  return (
    <div>
      <h4 className="font-semibold">Đối chiếu số dư</h4>
      <dl className="mt-1 text-sm tabular-nums">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-1.5">
            <dt className="text-muted">{k}</dt>
            <dd className="whitespace-nowrap">{v < 0 ? `−${formatVND(-v)}` : formatVND(v)}</dd>
          </div>
        ))}
        <div className={`mt-1 flex justify-between gap-4 border-t border-ink pt-2.5 font-semibold ${left < 0 ? 'text-danger' : ''}`}>
          <dt>Còn lại sau khi chuyển</dt>
          <dd className="whitespace-nowrap">{left < 0 ? `−${formatVND(-left)}` : formatVND(left)}</dd>
        </div>
      </dl>
    </div>
  )
}

/** Phiếu chi cho Ban tổ chức hoặc người bán lại vé: quét QR hoặc chép từng dòng để chuyển, rồi xác nhận hai bước (không phải gõ gì) */
function PayoutVoucher({ w, who, busy, onPaid, onClose }) {
  const [confirming, setConfirming] = useState(false)
  const { qr, memo } = w.transfer
  return (
    <section aria-label={`Phiếu chi ${w.code}`} className="rounded-sm border border-line bg-white">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line px-4 py-5 sm:px-6">
        <div className="min-w-0">
          <h3 className="font-display text-2xl font-medium">Phiếu chi {w.code}</h3>
          <p className="mt-0.5 text-sm text-muted">
            Chi cho {who} · yêu cầu lúc {fmtTime(w.createdAt)}
          </p>
        </div>
        <p className="font-display text-3xl font-medium tabular-nums">{formatVND(w.amount)}</p>
      </header>

      <div className="grid gap-x-10 gap-y-6 px-4 py-6 sm:px-6 lg:grid-cols-[auto_minmax(0,1fr)]">
        <div className="justify-self-center text-center lg:justify-self-start">
          {qr ? (
            <>
              <QrCode value={qr} size={232} label={`Mã QR chuyển khoản ${w.code}`} className="rounded-sm border border-line" />
              <p className="mt-2 text-sm font-semibold">Quét bằng ứng dụng ngân hàng</p>
              <p className="text-sm text-muted">Đã điền sẵn mọi thông tin</p>
            </>
          ) : (
            <p className="max-w-[232px] text-left text-sm">Chưa tạo được mã QR cho “{w.bankName}”. Hãy chuyển khoản theo thông tin bên cạnh.</p>
          )}
        </div>
        <div className="grid min-w-0 content-start gap-x-10 gap-y-6 xl:grid-cols-2">
          <div className="min-w-0">
            <h4 className="font-semibold">Thông tin chuyển khoản</h4>
            <dl className="mt-1">
              <CopyRow label="Ngân hàng" value={w.bankName} />
              <CopyRow label="Số tài khoản" value={w.accountNo} />
              <CopyRow label="Chủ tài khoản" value={w.accountName} />
              <CopyRow label="Số tiền" value={formatVND(w.amount)} copy={w.amount} />
              <CopyRow label="Nội dung" value={memo} />
            </dl>
          </div>
          <BalanceCheck w={w} />
        </div>
      </div>

      {confirming ? (
        <footer role="alertdialog" aria-label="Xác nhận đã chuyển khoản" className="space-y-4 rounded-b-sm border-t border-line bg-bg px-4 py-5 sm:px-6">
          <div>
            <p className="font-semibold">
              Ngân hàng đã báo chuyển thành công {formatVND(w.amount)} đến {w.accountName}?
            </p>
            <p className="mt-1 text-sm">Xác nhận rồi không hoàn tác được. {who} sẽ nhận email báo tiền đã chuyển.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="accent" disabled={busy} onClick={onPaid}>
              {busy ? 'Đang lưu…' : 'Xác nhận đã chuyển'}
            </Button>
            <Button variant="light" disabled={busy} onClick={() => setConfirming(false)}>
              Kiểm tra lại
            </Button>
          </div>
        </footer>
      ) : (
        <footer className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-5 sm:px-6">
          <Button variant="accent" onClick={() => setConfirming(true)}>
            Tôi đã chuyển khoản
          </Button>
          <Button variant="light" onClick={onClose}>
            Đóng phiếu
          </Button>
        </footer>
      )}
    </section>
  )
}

/** Vì sao khách xin hoàn tiền: đơn, sự kiện, lý do và lời mô tả */
function RefundFacts({ w }) {
  return (
    <div className="text-sm">
      <p>
        Đơn <b>{w.orderId}</b> · {w.eventTitle} · diễn {fmtTime(w.startsAt)}
      </p>
      <p className="break-words">
        <b>{REFUND_REASONS.find((r) => r.id === w.reason)?.label}</b>: {w.detail}
      </p>
    </div>
  )
}

function Row({ w, onDone, base, who }) {
  const refund = Boolean(w.orderId)
  const [confirming, setConfirming] = useState(false) // hoàn tiền: vé mất hiệu lực, không quay lại được nên hỏi lại một lần
  const toast = useToast()
  const [rejecting, setRejecting] = useState(false)
  const [paying, setPaying] = useState(false) // mở phiếu chi
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const st = (refund && REFUND_STATUS[w.status]) || withdrawStatus(w.status)

  const decide = async (decision) => {
    setBusy(true)
    setError('')
    try {
      await api(`${base}/${w.id}/decide`, { method: 'POST', body: decision === 'paid' ? { decision } : { decision, note: note.trim() } })
      toast(decision === 'paid' ? `Đã đánh dấu ${refund ? 'hoàn' : 'chuyển'} ${formatVND(w.amount)} cho ${who}` : `Đã từ chối yêu cầu của ${who}`)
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
          {refund && <RefundFacts w={w} />}
          {!paying && (
            <p className="text-xs text-muted">
              {w.bankName} · STK {w.accountNo} · {w.accountName} · gửi {fmtTime(w.createdAt)}
              {w.processedAt && ` · xử lý ${fmtTime(w.processedAt)}`}
            </p>
          )}
          {w.status === 'pending' && !paying && !refund && <p className="text-xs text-muted">{w.orgAvailable !== undefined ? 'Số dư còn lại của BTC sau yêu cầu này' : 'Khả dụng hiện tại'}: {formatVND(w.orgAvailable ?? w.userAvailable)}</p>}
          {w.code && w.status === 'paid' && (
            <p className="text-xs text-muted">
              Nội dung chuyển khoản {w.code.replace('-', '')}
              {w.processedBy && ` · người chi: ${w.processedBy}`}
            </p>
          )}
          {w.code && w.status === 'paid' && w.note && <p className="text-xs">Mã giao dịch: <b className="break-all">{w.note}</b></p>}
          {w.status === 'pending' && w.covered === false && <p className="text-sm font-semibold text-danger">Không đủ số dư: có đơn đã hoàn tiền sau khi gửi yêu cầu. Kiểm tra trước khi chuyển.</p>}
          {refund && w.status !== 'rejected' && w.note && <p className="text-xs text-muted">Ghi chú: {w.note}</p>}
          {w.status === 'rejected' && w.note && <p className="text-xs font-semibold text-danger">Lý do: {w.note}</p>}
        </div>
        <Stamp tone={st.tone}>{st.label}</Stamp>
        {w.status === 'pending' && !rejecting && !paying && !confirming && (
          <div className="flex gap-2">
            <Button size="sm" variant="accent" disabled={busy} onClick={() => (refund ? setConfirming(true) : setPaying(true))}>
              {refund ? 'Đã hoàn tiền' : 'Chuyển tiền'}
            </Button>
            <Button size="sm" variant="dangerLight" disabled={busy} onClick={() => setRejecting(true)}>
              Từ chối
            </Button>
          </div>
        )}
      </div>
      {paying && <PayoutVoucher w={w} who={who} busy={busy} onPaid={() => decide('paid')} onClose={() => setPaying(false)} />}
      {confirming && (
        <div role="alertdialog" aria-label="Xác nhận đã hoàn tiền" className="space-y-3 rounded-sm border border-line bg-bg p-4 text-sm">
          <p>
            Bạn đã chuyển khoản {formatVND(w.amount)} cho {w.accountName}? Xác nhận rồi không hoàn tác được: vé của đơn mất hiệu lực và chỗ được mở bán lại.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="accent" disabled={busy} onClick={() => decide('paid')}>
              {busy ? 'Đang lưu…' : 'Xác nhận đã hoàn'}
            </Button>
            <Button size="sm" variant="light" disabled={busy} onClick={() => setConfirming(false)}>
              Kiểm tra lại
            </Button>
          </div>
        </div>
      )}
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

/** Admin · Tài chính & rút tiền: GET /admin/withdrawals?status=… + duyệt từng yêu cầu. refunds: hoàn tiền đơn của khách */
const SCOPES = [
  { id: 'org', label: 'Ban tổ chức' },
  { id: 'resale', label: 'Bán lại vé' },
]

export default function FinanceView({ onChanged, initialScope = 'org', refunds = false }) {
  const [scope, setScope] = useState(initialScope) // org: tiền BTC · resale: tiền người bán vé lại (escrow)
  // key: đổi nguồn là bỏ hẳn danh sách cũ, không để dòng của BTC gửi nhầm sang API bán lại (hai bảng trùng số id)
  return <Requests key={scope} scope={scope} refunds={refunds} setScope={setScope} onChanged={onChanged} />
}

function Requests({ scope, setScope, refunds, onChanged }) {
  const [status, setStatus] = useState('pending')
  const base = refunds ? '/admin/refund-requests' : scope === 'org' ? '/admin/withdrawals' : '/admin/resale-withdrawals'
  const { data, error, loading, reload } = useApiQuery(base, { status })
  const list = (refunds ? data?.refunds : data?.withdrawals) || []
  const title = refunds ? 'Yêu cầu hoàn tiền' : 'Yêu cầu rút tiền'
  const done = () => {
    reload()
    onChanged?.()
  }

  return (
    <Panel
      title={title}
      action={
        <div className="flex flex-wrap items-center gap-2">
          {!refunds && <Toggle items={SCOPES} value={scope} onChange={setScope} />}
          <Toggle items={refunds ? REFUND_FILTERS : FILTERS} value={status} onChange={setStatus} />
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
        <ul aria-label={title} className="divide-y-2 divide-ink/10 border-y border-line">
          {list.map((w) => (
            <Row key={`${scope}-${w.id}-${w.status}`} w={w} onDone={done} base={base} who={w.orgName ?? w.userName} />
          ))}
        </ul>
      )}
    </Panel>
  )
}
