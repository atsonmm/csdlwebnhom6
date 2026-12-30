import { useState } from 'react'
import { Landmark } from 'lucide-react'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import Button from '@/components/common/Button'
import AmountField from '@/components/common/AmountField'
import { CodeStep, Summary, useMoneyCode } from '@/components/common/MoneyCode'
import { AsideBlock, ExitLink, MoneyFlow, MoneyResult, useFlowStep } from '@/components/common/MoneyFlow'
import { MIN_WITHDRAW, fmtTime } from './WithdrawalsView'
import { masked } from './PayoutAccount'

const amountError = (amount, available) => (amount < MIN_WITHDRAW ? `Số tiền rút tối thiểu ${formatVND(MIN_WITHDRAW)}` : amount > available ? 'Số dư khả dụng không đủ' : '')

/** Trang rút tiền của Ban tổ chức: số tiền → kiểm tra → mã gửi qua email → kết quả. Máy chủ tự lấy tài khoản đã lưu */
export default function WithdrawFlow({ balance, account, onExit, onEditAccount, onDone, onStale }) {
  const [amount, setAmount] = useState(0)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [result, setResult] = useState(null)
  const { available } = balance
  const money = useMoneyCode({
    key: `${amount}|${account?.bankName}|${account?.last4}`,
    send: (extra) => api('/organizer/withdrawals', { method: 'POST', body: { amount, ...extra } }),
    onSent: () => step.go(2),
    onDone: (r) => {
      setResult(r)
      step.reset()
      onDone(r)
    },
    onError: (err) => {
      setFormError(err.message)
      if (err.status !== 409) return
      step.reset() // số dư / tài khoản vừa đổi ở nơi khác
      onStale()
    },
  })
  const step = useFlowStep(amountError(amount, available) ? 0 : money.live ? 2 : 1)
  const exit = { onClick: onExit, label: 'Về trang Rút tiền' }

  if (result) {
    const w = result.withdrawal
    return (
      <MoneyResult
        title="Đã gửi yêu cầu rút tiền"
        amount={formatVND(w.amount)}
        rows={[
          ['Mã yêu cầu', w.code],
          ['Gửi lúc', fmtTime(w.createdAt)],
          ['Tài khoản nhận', `${w.bankName} ${masked(w.accountNo)}`],
          ['Chủ tài khoản', w.accountName],
          ['Số dư còn lại', formatVND(result.balance.available)],
        ]}
        next={['TicketNow kiểm tra yêu cầu rồi chuyển khoản về tài khoản trên.', 'Bạn nhận email khi tiền đã được chuyển, hoặc khi yêu cầu bị từ chối kèm lý do.', `Khi tiền về, tìm nội dung ${w.code.replace('-', '')} trong sao kê để đối chiếu.`]}
        actions={
          <Button variant="accent" size="lg" onClick={onExit}>
            Về trang Rút tiền
          </Button>
        }
      />
    )
  }
  if (!account || available < MIN_WITHDRAW)
    return (
      <div className="space-y-5">
        <ExitLink {...exit} />
        <div className="max-w-[640px] space-y-4 rounded-sm border border-line bg-surface p-5 sm:p-8">
          <h2 className="font-display text-2xl font-medium">{account ? 'Chưa đủ số dư để rút' : 'Bạn chưa có tài khoản nhận tiền'}</h2>
          <p className="text-sm">{account ? `Bạn có ${formatVND(available)} khả dụng, mỗi lần rút cần tối thiểu ${formatVND(MIN_WITHDRAW)}.` : 'Thêm tài khoản ngân hàng một lần, mọi khoản rút sau này đều chuyển về đó.'}</p>
          {!account && (
            <Button variant="accent" size="lg" onClick={onEditAccount}>
              Thêm tài khoản
            </Button>
          )}
        </div>
      </div>
    )

  const { at } = step
  const submit = () => {
    setFormError('')
    if (at === 2) return money.confirm()
    if (at === 1) return money.request()
    const err = amountError(amount, available)
    setError(err)
    if (!err) step.go(1)
  }
  return (
    <MoneyFlow
      label="Rút tiền về ngân hàng"
      exit={exit}
      steps={['Số tiền', 'Kiểm tra', 'Mã xác nhận']}
      at={at}
      title={['Bạn muốn rút bao nhiêu?', 'Kiểm tra yêu cầu rút', 'Nhập mã xác nhận'][at]}
      intro={at === 1 ? 'Đúng hết rồi thì gửi mã xác nhận về email của bạn.' : ''}
      error={formError}
      busy={money.busy}
      onSubmit={submit}
      onBack={at ? step.back : onExit}
      submitDisabled={at === 2 && !money.ready}
      submit={at === 0 ? 'Tiếp tục' : at === 1 ? (money.busy ? 'Đang gửi mã…' : 'Gửi mã xác nhận') : money.busy ? 'Đang xác nhận…' : `Rút ${formatVND(amount)}`}
      aside={
        <>
          <AsideBlock
            title="Số dư"
            rows={[
              ['Khả dụng', formatVND(available)],
              ...(balance.held ? [['Đang tạm giữ', formatVND(balance.held)]] : []),
              ...(balance.pending ? [['Đang chờ chuyển', formatVND(balance.pending)]] : []),
              ['Còn lại sau khi rút', formatVND(Math.max(0, available - amount))],
            ]}
          />
          <AsideBlock title="Tài khoản nhận">
            <div className="flex items-start gap-3 rounded-sm border border-line bg-white px-4 py-3 text-sm">
              <Landmark className="mt-0.5 size-5 shrink-0 text-ok" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-semibold tabular-nums">
                  {account.bankName} {masked(account.last4)}
                </p>
                <p className="break-words text-muted">{account.accountHolder}</p>
              </div>
            </div>
          </AsideBlock>
        </>
      }
    >
      {at === 0 && (
        <AmountField
          label="Số tiền rút"
          value={amount}
          max={available}
          error={error}
          hint={`Khả dụng ${formatVND(available)}, tối thiểu ${formatVND(MIN_WITHDRAW)} mỗi lần`}
          onChange={(n) => {
            setAmount(n)
            setError('')
          }}
        />
      )}
      {at === 1 && (
        <Summary
          rows={[
            ['Số tiền nhận', <b key="a" className="text-xl">{formatVND(amount)}</b>],
            ['Ngân hàng', account.bankName],
            ['Số tài khoản', masked(account.last4)],
            ['Chủ tài khoản', account.accountHolder],
          ]}
        />
      )}
      {at === 2 && <CodeStep {...money.step} />}
    </MoneyFlow>
  )
}
