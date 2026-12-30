import { useState } from 'react'
import { api } from '@/services/api'
import Button from '@/components/common/Button'
import BankFields, { bankErrors, cleanHolder, digits, spaced } from '@/components/common/BankFields'
import { CodeStep, Summary, useMoneyCode } from '@/components/common/MoneyCode'
import { AsideBlock, ExitLink, MoneyFlow, MoneyResult, useFlowStep } from '@/components/common/MoneyFlow'
import { Field, inputCls } from '@/pages/Organizer/create/ui'
import { masked } from './PayoutAccount'

/** Trang thêm / đổi tài khoản nhận tiền: tài khoản → kiểm tra + mật khẩu → mã gửi qua email → kết quả */
export default function PayoutFlow({ account, hasPassword, pending, canWithdraw, onExit, onWithdraw, onSaved }) {
  const [old] = useState(account) // tài khoản lúc mở trang: lưu xong vẫn nói được đã thay cho tài khoản nào
  const [f, setF] = useState({ bankName: '', number: '', again: '', holder: account?.accountHolder || '' })
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [result, setResult] = useState(null)
  const accountNumber = digits(f.number)
  const accountHolder = cleanHolder(f.holder)
  const money = useMoneyCode({
    key: `${f.bankName}|${accountNumber}|${accountHolder}`,
    send: (extra) => api('/organizer/payout', { method: 'PUT', body: { bankName: f.bankName, accountNumber, accountHolder, ...(hasPassword && { password }), ...extra } }),
    onSent: () => step.go(2),
    onDone: (r) => {
      setResult(r)
      step.reset()
      onSaved(r)
    },
    onError: (err) => {
      setErrors(/^Mật khẩu/.test(err.message) ? { password: err.message } : { form: err.message })
      if (err.status === 409) step.reset() // vừa có yêu cầu rút chờ xử lý ở nơi khác
    },
  })
  const step = useFlowStep(Object.keys(bankErrors(f)).length ? 0 : money.live ? 2 : 1)
  const exit = { onClick: onExit, label: 'Về trang Rút tiền' }

  if (result)
    return (
      <MoneyResult
        title={old ? 'Đã đổi tài khoản nhận tiền' : 'Đã lưu tài khoản nhận tiền'}
        rows={[['Ngân hàng', result.account.bankName], ['Số tài khoản', masked(result.account.last4)], ['Chủ tài khoản', result.account.accountHolder], ...(old ? [['Thay cho', `${old.bankName} ${masked(old.last4)}`]] : [])]}
        next={['Mọi khoản rút từ giờ sẽ chuyển về tài khoản này.', 'TicketNow gửi thêm một email báo thay đổi. Nếu không phải bạn làm, hãy đổi mật khẩu ngay.']}
        actions={
          <>
            {canWithdraw && (
              <Button variant="accent" size="lg" onClick={onWithdraw}>
                Rút tiền ngay
              </Button>
            )}
            <Button variant={canWithdraw ? 'light' : 'accent'} size="lg" onClick={onExit}>
              Về trang Rút tiền
            </Button>
          </>
        }
      />
    )
  if (pending)
    return (
      <div className="space-y-5">
        <ExitLink {...exit} />
        <div className="max-w-[640px] space-y-2 rounded-sm border border-line bg-surface p-5 sm:p-8">
          <h2 className="font-display text-2xl font-medium">Chưa đổi được tài khoản lúc này</h2>
          <p className="text-sm">Bạn đang có yêu cầu rút chờ xử lý. Khi yêu cầu đó được chuyển hoặc bị từ chối, bạn đổi được ngay.</p>
        </div>
      </div>
    )

  const { at } = step
  const submit = () => {
    if (at === 2) return money.confirm()
    const errs = at === 0 ? bankErrors(f) : hasPassword && !password ? { password: 'Vui lòng nhập mật khẩu' } : {}
    setErrors(errs)
    if (Object.keys(errs).length) return
    if (at === 0) step.go(1)
    else money.request()
  }
  return (
    <MoneyFlow
      label={old ? 'Đổi tài khoản nhận tiền' : 'Thêm tài khoản nhận tiền'}
      exit={exit}
      steps={['Tài khoản', 'Kiểm tra', 'Mã xác nhận']}
      at={at}
      title={[old ? 'Tài khoản mới' : 'Tài khoản của bạn', 'Kiểm tra tài khoản mới', 'Nhập mã xác nhận'][at]}
      intro={at === 1 ? 'So lại từng số với ứng dụng ngân hàng của bạn trước khi gửi mã.' : ''}
      error={errors.form}
      busy={money.busy}
      onSubmit={submit}
      onBack={at ? step.back : onExit}
      submitDisabled={at === 2 && !money.ready}
      submit={at === 0 ? 'Tiếp tục' : at === 1 ? (money.busy ? 'Đang gửi mã…' : 'Gửi mã xác nhận') : money.busy ? 'Đang lưu…' : 'Lưu tài khoản'}
      aside={
        <>
          {old && <AsideBlock title="Tài khoản đang dùng" rows={[['Ngân hàng', old.bankName], ['Số tài khoản', masked(old.last4)], ['Chủ tài khoản', old.accountHolder]]} />}
          {at === 2 && <AsideBlock title="Đổi thành" rows={[['Ngân hàng', f.bankName], ['Số tài khoản', masked(accountNumber)], ['Chủ tài khoản', accountHolder]]} />}
          <AsideBlock title="Lưu ý">
            <ul className="list-disc space-y-1.5 pl-5 text-sm">
              <li>Sai một số là tiền có thể về tài khoản của người khác.</li>
              <li>Tài khoản này nhận tiền của tất cả sự kiện.</li>
              <li>Khi có yêu cầu rút đang chờ thì chưa đổi được.</li>
            </ul>
          </AsideBlock>
        </>
      }
    >
      {at === 0 && (
        <BankFields
          value={f}
          errors={errors}
          onChange={(x) => {
            setF((v) => ({ ...v, ...x }))
            setErrors((e) => ({ ...e, ...Object.fromEntries(Object.keys(x).map((k) => [k, ''])) }))
          }}
        />
      )}
      {at === 1 && (
        <>
          <Summary rows={[['Ngân hàng', f.bankName], ['Số tài khoản', <b key="n" className="text-xl">{spaced(accountNumber)}</b>], ['Chủ tài khoản', accountHolder]]} />
          {hasPassword && (
            <Field label="Mật khẩu TicketNow" error={errors.password} hint="Để chắc chắn chính bạn đang thay đổi nơi nhận tiền.">
              <input
                className={inputCls}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setErrors({})
                }}
              />
            </Field>
          )}
        </>
      )}
      {at === 2 && <CodeStep {...money.step} />}
    </MoneyFlow>
  )
}
