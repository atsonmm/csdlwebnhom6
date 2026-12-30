import { useState } from 'react'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import Button from '@/components/common/Button'
import { Field, inputCls } from '@/pages/Organizer/create/ui'
import { MIN_WITHDRAW } from './WithdrawalsView'
import { masked, MoneyDialog } from './PayoutAccount'

const grouped = (n) => (n ? n.toLocaleString('vi-VN') : '')

/** Rút tiền của Ban tổ chức: nhập số tiền → xác nhận → POST /organizer/withdrawals (máy chủ tự lấy tài khoản đã lưu) */
export default function OrgWithdrawDialog({ available, account, onClose, onDone }) {
  const [amount, setAmount] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const to = `${account.bankName} ${masked(account.last4)}`

  const submit = async (e) => {
    e.preventDefault()
    if (!confirming) {
      const err = amount < MIN_WITHDRAW ? 'Số tiền rút tối thiểu 50.000 ₫' : amount > available ? 'Số dư khả dụng không đủ' : ''
      setError(err)
      setFormError('')
      if (!err) setConfirming(true)
      return
    }
    setBusy(true)
    try {
      onDone(await api('/organizer/withdrawals', { method: 'POST', body: { amount } }))
    } catch (err) {
      setFormError(err.message)
      setConfirming(false)
      setBusy(false)
      if (err.status === 409) onDone(null) // số dư / tài khoản đã đổi → cha tải lại, hộp vẫn mở để báo lỗi
    }
  }

  return (
    <MoneyDialog label="Rút tiền về ngân hàng" title={confirming ? 'Xác nhận rút tiền' : 'Rút về ngân hàng'} busy={busy} onClose={onClose} onSubmit={submit} error={formError}>
      {confirming ? (
        <>
          <dl className="divide-y divide-line border-y border-line text-sm">
            {[
              ['Số tiền nhận', <b key="a" className="text-xl tabular-nums">{formatVND(amount)}</b>],
              ['Đến', to],
              ['Chủ tài khoản', account.accountHolder],
              ['Số dư còn lại', formatVND(available - amount)],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 py-3">
                <dt className="text-muted">{k}</dt>
                <dd className="min-w-0 break-words text-right font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-muted">Hãy kiểm tra kỹ tài khoản nhận. TicketNow chuyển khoản xong sẽ gửi email kèm mã giao dịch ngân hàng.</p>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">
            Khả dụng: <b className="text-ink">{formatVND(available)}</b> · tối thiểu {formatVND(MIN_WITHDRAW)}
          </p>
          <Field label="Số tiền (₫)" error={error}>
            <input autoFocus className={`${inputCls} h-14 text-2xl font-semibold tabular-nums`} inputMode="numeric" value={grouped(amount)} placeholder="0" onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, '').slice(0, 12)))} />
          </Field>
          <Button variant="light" size="sm" onClick={() => setAmount(available)}>
            Rút tất cả
          </Button>
          <div className="rounded-sm border border-line bg-bg px-4 py-3 text-sm">
            <p>
              Chuyển đến <b className="tabular-nums">{to}</b>
            </p>
            <p className="text-muted">Còn lại sau khi rút: {formatVND(Math.max(0, available - amount))}</p>
          </div>
        </>
      )}
      <div className="flex justify-end gap-3">
        <Button variant="light" onClick={confirming ? () => setConfirming(false) : onClose} disabled={busy}>
          {confirming ? 'Quay lại' : 'Huỷ'}
        </Button>
        <Button type="submit" variant="accent" disabled={busy}>
          {busy ? 'Đang gửi…' : confirming ? 'Xác nhận rút' : 'Tiếp tục'}
        </Button>
      </div>
    </MoneyDialog>
  )
}
