import { useEffect, useState } from 'react'
import { AlertCircle, Landmark, X } from 'lucide-react'
import { api } from '@/services/api'
import { BANKS } from '@/constants/banks'
import { normalizeVi } from '@/utils/utils'
import { Panel } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import { CodeStep, Steps, Summary, useMoneyCode } from '@/components/common/MoneyCode'
import { Field, inputCls } from '@/pages/Organizer/create/ui'

/** "**** 6789": chỉ hiện 4 số cuối của tài khoản nhận tiền */
export const masked = (accountNo) => `**** ${String(accountNo ?? '').slice(-4)}`

export const cleanHolder = (s) => normalizeVi(s).toUpperCase()

/** Khung hộp thoại dùng chung cho phần tiền của Ban tổ chức: Esc / bấm nền để đóng (trừ lúc đang gửi) */
export function MoneyDialog({ label, title, busy, onClose, onSubmit, error, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form role="dialog" aria-modal="true" aria-label={label || title} onSubmit={onSubmit} noValidate className="max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-sm border border-line bg-surface p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-2xl font-medium">{title}</h2>
          <button type="button" aria-label="Đóng" onClick={onClose} disabled={busy} className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-ink/10">
            <X className="size-4" />
          </button>
        </div>
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-sm border border-danger bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
        )}
        {children}
      </form>
    </div>
  )
}

const digits = (s) => s.replace(/[ .-]/g, '')
const spaced = (s) => s.replace(/(\d{4})(?=\d)/g, '$1 ')

/** Lưu / đổi tài khoản nhận tiền: nhập → kiểm tra + mật khẩu → mã gửi qua email → PUT /organizer/payout */
export function PayoutDialog({ account, hasPassword, onClose, onSaved }) {
  const [f, setF] = useState({ bankName: '', accountNumber: '', again: '', accountHolder: account?.accountHolder || '', password: '' })
  const [errors, setErrors] = useState({})
  const [checking, setChecking] = useState(false)
  const set = (k) => (e) => {
    const { value } = e.target
    setF((x) => ({ ...x, [k]: value }))
    setErrors((x) => ({ ...x, [k]: '' }))
  }
  const accountNumber = digits(f.accountNumber)
  const accountHolder = cleanHolder(f.accountHolder)
  const money = useMoneyCode({
    send: (extra) => api('/organizer/payout', { method: 'PUT', body: { bankName: f.bankName, accountNumber, accountHolder, ...(hasPassword && { password: f.password }), ...extra } }),
    onDone: onSaved,
    onError: (err) => setErrors(/^Mật khẩu/.test(err.message) ? { password: err.message } : { form: err.message }),
  })
  const at = money.sent ? 2 : checking ? 1 : 0

  const submit = (e) => {
    e.preventDefault()
    if (at === 2) return money.ready && money.confirm()
    const errs = {}
    if (at === 0) {
      if (!f.bankName) errs.bankName = 'Vui lòng chọn ngân hàng'
      if (!/^\d{6,20}$/.test(accountNumber)) errs.accountNumber = 'Số tài khoản chỉ gồm 6–20 chữ số'
      else if (digits(f.again) !== accountNumber) errs.again = 'Hai lần nhập số tài khoản chưa giống nhau'
      if (accountHolder.length < 2) errs.accountHolder = 'Vui lòng nhập tên chủ tài khoản'
    } else if (hasPassword && !f.password) errs.password = 'Vui lòng nhập mật khẩu'
    setErrors(errs)
    if (Object.keys(errs).length) return
    if (at === 0) setChecking(true)
    else money.request()
  }
  const back = () => {
    setErrors({})
    if (at === 2) money.back()
    else if (at === 1) setChecking(false)
    else onClose()
  }
  const title = at === 2 ? 'Nhập mã xác nhận' : at === 1 ? 'Kiểm tra tài khoản mới' : account ? 'Đổi tài khoản nhận tiền' : 'Thêm tài khoản nhận tiền'

  return (
    <MoneyDialog label={account ? 'Đổi tài khoản nhận tiền' : 'Thêm tài khoản nhận tiền'} title={title} busy={money.busy} onClose={onClose} onSubmit={submit} error={errors.form}>
      <Steps labels={['Tài khoản', 'Kiểm tra', 'Mã xác nhận']} at={at} />
      {at === 0 && (
        <>
          {account && (
            <div className="flex items-start gap-3 rounded-sm border border-line bg-bg px-4 py-3 text-sm">
              <Landmark className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
              <div className="min-w-0">
                <p className="text-muted">Đang dùng</p>
                <p className="font-semibold tabular-nums">
                  {account.bankName} {masked(account.last4)}
                </p>
                <p className="break-words text-muted">{account.accountHolder}</p>
              </div>
            </div>
          )}
          <Field label={account ? 'Ngân hàng mới' : 'Ngân hàng'} error={errors.bankName}>
            <select className={inputCls} value={f.bankName} onChange={set('bankName')}>
              <option value="">Chọn ngân hàng</option>
              {BANKS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </Field>
          <Field label={account ? 'Số tài khoản mới' : 'Số tài khoản'} error={errors.accountNumber}>
            <input className={`${inputCls} tabular-nums`} inputMode="numeric" autoComplete="off" maxLength={26} value={f.accountNumber} onChange={set('accountNumber')} />
          </Field>
          <Field label="Nhập lại số tài khoản" error={errors.again} hint="Sai một số là tiền có thể về tài khoản của người khác.">
            <input className={`${inputCls} tabular-nums`} inputMode="numeric" autoComplete="off" maxLength={26} value={f.again} onChange={set('again')} />
          </Field>
          <Field label="Chủ tài khoản" error={errors.accountHolder} hint="Chữ hoa không dấu, đúng như trên ứng dụng ngân hàng.">
            <input className={inputCls} autoComplete="off" maxLength={60} value={f.accountHolder} onChange={set('accountHolder')} onBlur={() => setF((x) => ({ ...x, accountHolder: cleanHolder(x.accountHolder) }))} placeholder="CONG TY SU KIEN ABC" />
          </Field>
        </>
      )}
      {at === 1 && (
        <>
          <Summary rows={[['Ngân hàng', f.bankName], ['Số tài khoản', spaced(accountNumber)], ['Chủ tài khoản', accountHolder], ...(account ? [['Thay cho', `${account.bankName} ${masked(account.last4)}`]] : [])]} />
          <p className="text-sm">Mọi khoản rút từ giờ sẽ chuyển về tài khoản này. Hãy so lại với ứng dụng ngân hàng của bạn.</p>
          {hasPassword && (
            <Field label="Mật khẩu TicketNow" error={errors.password} hint="Để chắc chắn chính bạn đang thay đổi nơi nhận tiền.">
              <input autoFocus className={inputCls} type="password" autoComplete="current-password" value={f.password} onChange={set('password')} />
            </Field>
          )}
        </>
      )}
      {at === 2 && (
        <>
          <Summary rows={[['Tài khoản mới', `${f.bankName} ${masked(accountNumber)}`], ['Chủ tài khoản', accountHolder]]} />
          <CodeStep {...money.step} />
        </>
      )}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 pt-1">
        <Button variant="light" onClick={back} disabled={money.busy}>
          {at ? 'Quay lại' : 'Huỷ'}
        </Button>
        <Button type="submit" variant="accent" disabled={money.busy || (at === 2 && !money.ready)}>
          {at === 0 ? 'Tiếp tục' : at === 1 ? (money.busy ? 'Đang gửi mã…' : 'Gửi mã xác nhận') : money.busy ? 'Đang lưu…' : 'Lưu tài khoản'}
        </Button>
      </div>
    </MoneyDialog>
  )
}

/** Khối "Tài khoản nhận tiền" trên trang Rút tiền: nơi duy nhất để lưu / đổi */
export default function PayoutAccount({ account, pending, onEdit }) {
  const blocked = pending ? 'Đang có yêu cầu rút chờ xử lý nên chưa đổi được tài khoản.' : ''
  return (
    <Panel
      title="Tài khoản nhận tiền"
      action={
        <Button variant={account ? 'light' : 'accent'} disabled={Boolean(blocked)} onClick={onEdit}>
          {account ? 'Thay đổi' : 'Thêm tài khoản'}
        </Button>
      }
    >
      <div className="flex items-start gap-3">
        <Landmark className="mt-0.5 size-6 shrink-0 text-ok" />
        {account ? (
          <div className="min-w-0">
            <p className="font-semibold tabular-nums">
              {account.bankName} · {masked(account.last4)}
            </p>
            <p className="break-words text-sm text-muted">{account.accountHolder}</p>
          </div>
        ) : (
          <p className="text-sm">Bạn chưa lưu tài khoản nào. Thêm một lần, mọi khoản rút sau này đều chuyển về đây.</p>
        )}
      </div>
      {blocked && <p className="mt-3 text-sm text-muted">{blocked}</p>}
    </Panel>
  )
}
