import { useEffect, useState } from 'react'
import { AlertCircle, Landmark, X } from 'lucide-react'
import { api } from '@/services/api'
import { BANKS } from '@/constants/banks'
import { normalizeVi } from '@/utils/utils'
import { Panel } from '@/components/common/widgets'
import Button from '@/components/common/Button'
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

/** Lưu / đổi tài khoản nhận tiền: PUT /organizer/payout (cần mật khẩu) */
export function PayoutDialog({ account, onClose, onSaved }) {
  const [f, setF] = useState({ bankName: BANKS.includes(account?.bankName) ? account.bankName : '', accountNumber: '', accountHolder: account?.accountHolder || '', password: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    const accountNumber = f.accountNumber.replace(/[ .-]/g, '')
    const errs = {}
    if (!f.bankName) errs.bankName = 'Vui lòng chọn ngân hàng'
    if (!/^\d{6,20}$/.test(accountNumber)) errs.accountNumber = 'Số tài khoản chỉ gồm 6–20 chữ số'
    if (cleanHolder(f.accountHolder).length < 2) errs.accountHolder = 'Vui lòng nhập tên chủ tài khoản'
    if (!f.password) errs.password = 'Vui lòng nhập mật khẩu'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      onSaved(await api('/organizer/payout', { method: 'PUT', body: { ...f, accountNumber, accountHolder: cleanHolder(f.accountHolder) } }))
    } catch (err) {
      setErrors(/^Mật khẩu/.test(err.message) ? { password: err.message } : { form: err.message })
      setBusy(false)
    }
  }

  return (
    <MoneyDialog title={account ? 'Đổi tài khoản nhận tiền' : 'Thêm tài khoản nhận tiền'} busy={busy} onClose={onClose} onSubmit={submit} error={errors.form}>
      <Field label="Ngân hàng" required error={errors.bankName}>
        <select className={inputCls} value={f.bankName} onChange={set('bankName')}>
          <option value="">Chọn ngân hàng</option>
          {BANKS.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
      </Field>
      <Field label="Số tài khoản" required error={errors.accountNumber}>
        <input className={inputCls} inputMode="numeric" autoComplete="off" maxLength={26} value={f.accountNumber} onChange={set('accountNumber')} placeholder="0123456789" />
      </Field>
      <Field label="Chủ tài khoản" required error={errors.accountHolder} hint="Chữ hoa không dấu, đúng như trên ứng dụng ngân hàng.">
        <input className={inputCls} autoComplete="off" maxLength={60} value={f.accountHolder} onChange={set('accountHolder')} onBlur={() => setF((x) => ({ ...x, accountHolder: cleanHolder(x.accountHolder) }))} placeholder="CONG TY SU KIEN ABC" />
      </Field>
      <Field label="Mật khẩu TicketNow" required error={errors.password} hint="Để chắc chắn chính bạn đang thay đổi nơi nhận tiền.">
        <input className={inputCls} type="password" autoComplete="current-password" value={f.password} onChange={set('password')} />
      </Field>
      <div className="flex justify-end gap-3">
        <Button variant="light" onClick={onClose} disabled={busy}>
          Huỷ
        </Button>
        <Button type="submit" variant="accent" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu tài khoản'}
        </Button>
      </div>
    </MoneyDialog>
  )
}

/** Khối "Tài khoản nhận tiền" trên trang Rút tiền: nơi duy nhất để lưu / đổi */
export default function PayoutAccount({ account, hasPassword, pending, onEdit }) {
  const blocked = pending ? 'Đang có yêu cầu rút chờ xử lý nên chưa đổi được tài khoản.' : !hasPassword ? 'Bạn đang đăng nhập bằng Google và chưa có mật khẩu. Hãy đăng xuất, chọn “Quên mật khẩu” ở màn đăng nhập để tạo mật khẩu, rồi quay lại đây.' : ''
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
