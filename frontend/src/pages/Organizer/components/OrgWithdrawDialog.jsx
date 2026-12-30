import { useState } from 'react'
import { Landmark } from 'lucide-react'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import Button from '@/components/common/Button'
import { CodeStep, Steps, Summary, useMoneyCode } from '@/components/common/MoneyCode'
import { inputCls } from '@/pages/Organizer/create/ui'
import { MIN_WITHDRAW } from './WithdrawalsView'
import { masked, MoneyDialog } from './PayoutAccount'

const grouped = (n) => (n ? n.toLocaleString('vi-VN') : '')
const TITLES = ['Rút về ngân hàng', 'Kiểm tra yêu cầu rút', 'Nhập mã xác nhận']

/** Rút tiền của Ban tổ chức: số tiền → kiểm tra → mã gửi qua email → POST /organizer/withdrawals (máy chủ tự lấy tài khoản đã lưu) */
export default function OrgWithdrawDialog({ available, account, onClose, onDone }) {
  const [amount, setAmount] = useState(0)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const money = useMoneyCode({
    send: (extra) => api('/organizer/withdrawals', { method: 'POST', body: { amount, ...extra } }),
    onDone,
    onError: (err) => {
      setFormError(err.message)
      if (err.status !== 409) return
      setChecking(false)
      onDone(null) // số dư / tài khoản đã đổi → cha tải lại, hộp vẫn mở để báo lỗi
    },
  })
  const at = money.sent ? 2 : checking ? 1 : 0

  const submit = (e) => {
    e.preventDefault()
    setFormError('')
    if (at === 2) return money.ready && money.confirm()
    if (at === 1) return money.request()
    const err = amount < MIN_WITHDRAW ? 'Số tiền rút tối thiểu 50.000 ₫' : amount > available ? 'Số dư khả dụng không đủ' : ''
    setError(err)
    if (!err) setChecking(true)
  }
  const back = () => (at === 2 ? money.back() : at === 1 ? setChecking(false) : onClose())

  return (
    <MoneyDialog label="Rút tiền về ngân hàng" title={TITLES[at]} busy={money.busy} onClose={onClose} onSubmit={submit} error={formError}>
      <Steps labels={['Số tiền', 'Kiểm tra', 'Mã xác nhận']} at={at} />
      {at === 0 && (
        <>
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-sm text-muted">Số dư khả dụng</span>
            <b className="font-display text-2xl font-medium tabular-nums">{formatVND(available)}</b>
          </div>
          <div>
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="so-tien-rut" className="text-sm font-bold">
                Số tiền rút
              </label>
              <button type="button" onClick={() => setAmount(available)} className="min-h-11 text-sm font-semibold text-accent underline underline-offset-4">
                Rút tất cả
              </button>
            </div>
            <div className="relative">
              <input
                id="so-tien-rut"
                autoFocus
                className={`${inputCls} h-16 pr-12 text-3xl! font-semibold tabular-nums`}
                inputMode="numeric"
                autoComplete="off"
                value={grouped(amount)}
                placeholder="0"
                aria-invalid={Boolean(error)}
                onChange={(e) => {
                  setAmount(Number(e.target.value.replace(/\D/g, '').slice(0, 12)))
                  setError('')
                }}
              />
              <span aria-hidden className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-xl text-muted">
                ₫
              </span>
            </div>
            <p className={`mt-1.5 text-sm ${error ? 'font-semibold text-danger' : 'text-muted'}`}>{error || `Tối thiểu ${formatVND(MIN_WITHDRAW)} mỗi lần rút`}</p>
          </div>
          <div>
            <p className="mb-1.5 text-sm font-bold">Tài khoản nhận</p>
            <div className="flex items-start gap-3 rounded-sm border border-line bg-bg px-4 py-3">
              <Landmark className="mt-0.5 size-5 shrink-0 text-ok" aria-hidden />
              <div className="min-w-0 text-sm">
                <p className="font-semibold tabular-nums">
                  {account.bankName} {masked(account.last4)}
                </p>
                <p className="break-words text-muted">{account.accountHolder}</p>
              </div>
            </div>
          </div>
        </>
      )}
      {at === 1 && (
        <>
          <div className="text-center">
            <p className="text-sm text-muted">Bạn sẽ nhận</p>
            <p className="font-display text-4xl font-medium tabular-nums">{formatVND(amount)}</p>
          </div>
          <Summary
            rows={[
              ['Ngân hàng', account.bankName],
              ['Số tài khoản', masked(account.last4)],
              ['Chủ tài khoản', account.accountHolder],
              ['Số dư trước khi rút', formatVND(available)],
              ['Số dư còn lại', formatVND(available - amount)],
            ]}
          />
          <p className="text-sm text-muted">TicketNow kiểm tra rồi mới chuyển khoản. Tiền được chuyển thì bạn nhận email báo.</p>
        </>
      )}
      {at === 2 && (
        <>
          <Summary rows={[['Rút', formatVND(amount)], ['Về', `${account.bankName} ${masked(account.last4)}`]]} />
          <CodeStep {...money.step} />
        </>
      )}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 pt-1">
        <Button variant="light" onClick={back} disabled={money.busy}>
          {at ? 'Quay lại' : 'Huỷ'}
        </Button>
        <Button type="submit" variant="accent" disabled={money.busy || (at === 2 && !money.ready)}>
          {at === 0 ? 'Tiếp tục' : at === 1 ? (money.busy ? 'Đang gửi mã…' : 'Gửi mã xác nhận') : money.busy ? 'Đang xác nhận…' : `Rút ${formatVND(amount)}`}
        </Button>
      </div>
    </MoneyDialog>
  )
}
