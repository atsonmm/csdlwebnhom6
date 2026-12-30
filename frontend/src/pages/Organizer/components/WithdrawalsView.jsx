import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, X } from 'lucide-react'
import { api } from '@/services/api'
import { tx } from '@/i18n'
import { formatVND } from '@/utils/format'
import { Panel, Stamp, StatCard } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'

export const MIN_WITHDRAW = 50000

/** Nhãn trạng thái yêu cầu rút tiền (dùng chung BTC + Admin) */
export const WITHDRAW_STATUS = {
  pending: { label: 'Chờ xử lý', tone: 'amber' },
  paid: { label: 'Đã chuyển', tone: 'forest' },
  rejected: { label: 'Từ chối', tone: 'tomato' },
}
export const withdrawStatus = (s) => WITHDRAW_STATUS[s] || { label: String(s ?? '—'), tone: 'muted' }

export const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—')

/** GET /organizer/withdrawals → { data: { balance, withdrawals }, error, loading, reload, setData } */
export function useWithdrawals() {
  const [state, setState] = useState({ data: null, error: '', loading: true })
  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true }))
    return api('/organizer/withdrawals')
      .then((data) => setState({ data, error: '', loading: false }))
      .catch((err) => setState((s) => ({ ...s, error: err.message, loading: false })))
  }, [])
  useEffect(() => {
    reload()
  }, [reload])
  const setData = (fn) => setState((s) => ({ ...s, data: fn(s.data) }))
  return { ...state, reload, setData }
}

const inputCls = 'h-11 w-full rounded-sm border border-line bg-white px-3.5 text-sm outline-none transition focus:border-accent'

/** Kiểm tra trên giao diện (máy chủ vẫn kiểm tra lại) → { field: câu lỗi } */
function validate(f, available) {
  const e = {}
  const amount = Number(String(f.amount).replace(/\D/g, ''))
  if (!amount || amount < MIN_WITHDRAW) e.amount = tx('Số tiền rút tối thiểu 50.000 ₫')
  else if (amount > available) e.amount = tx('Số dư khả dụng không đủ')
  if (f.bankName.trim().length < 2) e.bankName = tx('Vui lòng nhập tên ngân hàng')
  if (!/^\d{6,20}$/.test(f.accountNo.trim())) e.accountNo = tx('Số tài khoản chỉ gồm 6–20 chữ số')
  if (f.accountName.trim().length < 2) e.accountName = tx('Vui lòng nhập tên chủ tài khoản')
  return e
}

/** Lỗi 400 của máy chủ → gắn vào ô tương ứng */
function fieldOf(message) {
  if (/tiền|Số dư/.test(message)) return 'amount'
  if (/ngân hàng/.test(message)) return 'bankName'
  if (/Số tài khoản/.test(message)) return 'accountNo'
  if (/chủ tài khoản/.test(message)) return 'accountName'
  return 'form'
}

/** Hộp rút tiền: POST /organizer/withdrawals */
export function WithdrawDialog({ available, defaults, onClose, onDone, endpoint = '/organizer/withdrawals' }) {
  // defaults: tài khoản đã lưu ở bước 4 của wizard (GET /organizer/me → organizer.payout)
  const [f, setF] = useState({ amount: String(available), bankName: defaults?.bankName || '', accountNo: defaults?.accountNumber || '', accountName: defaults?.accountHolder || '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const submit = async (e) => {
    e.preventDefault()
    const errs = validate(f, available)
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const body = { amount: Number(String(f.amount).replace(/\D/g, '')), bankName: f.bankName.trim(), accountNo: f.accountNo.trim(), accountName: f.accountName.trim() }
      onDone(await api(endpoint, { method: 'POST', body }))
    } catch (err) {
      setErrors({ [err.status === 409 ? 'form' : fieldOf(err.message)]: err.message })
      if (err.status === 409) onDone(null) // số dư đã đổi → cha tải lại, hộp vẫn mở để báo lỗi
      setBusy(false)
    }
  }

  const Err = ({ k }) => (errors[k] ? <span className="mt-1 block text-xs font-semibold text-danger">{errors[k]}</span> : null)

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form role="dialog" aria-modal="true" aria-label={tx('Rút tiền về ngân hàng')} onSubmit={submit} noValidate className="w-full max-w-md space-y-4 rounded-sm border border-line bg-surface p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-2xl font-medium">{tx('Rút về ngân hàng')}</h2>
          <button type="button" aria-label="Đóng" onClick={onClose} disabled={busy} className="grid size-8 place-items-center rounded-full hover:bg-ink/10">
            <X className="size-4" />
          </button>
        </div>
        <p className="text-sm text-muted">
          Khả dụng: <b className="text-ink">{formatVND(available)}</b> · tối thiểu {formatVND(MIN_WITHDRAW)}
        </p>
        {errors.form && (
          <p role="alert" className="flex items-start gap-2 rounded-sm border border-danger bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" /> {errors.form}
          </p>
        )}
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">{tx('Số tiền (₫)')}</span>
          <input className={inputCls} inputMode="numeric" value={f.amount} onChange={set('amount')} />
          <Err k="amount" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">{tx('Ngân hàng')}</span>
          <input className={inputCls} value={f.bankName} onChange={set('bankName')} placeholder="Vietcombank" maxLength={60} />
          <Err k="bankName" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">{tx('Số tài khoản')}</span>
          <input className={inputCls} inputMode="numeric" value={f.accountNo} onChange={set('accountNo')} placeholder="0123456789" maxLength={20} />
          <Err k="accountNo" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">{tx('Tên chủ tài khoản')}</span>
          <input className={inputCls} value={f.accountName} onChange={set('accountName')} placeholder="NGUYEN VAN A" maxLength={60} />
          <Err k="accountName" />
        </label>
        <div className="flex justify-end gap-3">
          <Button variant="light" onClick={onClose} disabled={busy}>
            {tx('Huỷ')}
          </Button>
          <Button type="submit" variant="dark" className="bg-ok" disabled={busy}>
            {busy ? tx('Đang gửi…') : tx('Gửi yêu cầu')}
          </Button>
        </div>
      </form>
    </div>
  )
}

/** Trang "Rút tiền" của Ban tổ chức: số dư thật + lịch sử yêu cầu */
export default function WithdrawalsView({ wd, onWithdraw }) {
  const { data, error, loading, reload } = wd
  const b = data?.balance

  return (
    <div className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard tone="forest" eyebrow="Số dư khả dụng" value={formatVND(b?.available ?? 0)} note="rút được ngay" />
        <StatCard eyebrow="Đang tạm giữ" value={formatVND(b?.held ?? 0)} note="rút được sau khi sự kiện diễn xong" />
        <StatCard eyebrow="Chờ duyệt" value={formatVND(b?.pending ?? 0)} note="yêu cầu đang chờ sàn chuyển" />
        <StatCard tone="cobalt" eyebrow="Đã chuyển" value={formatVND(b?.paid ?? 0)} note={`thực nhận đã quyết toán: ${formatVND(b?.settledNet ?? 0)}`} />
      </div>
      <div>
        <Button variant="accent" disabled={!b || b.available < MIN_WITHDRAW} onClick={onWithdraw}>
          Rút về ngân hàng
        </Button>
        {b && b.available < MIN_WITHDRAW && <p className="mt-2 text-xs text-muted">Cần tối thiểu {formatVND(MIN_WITHDRAW)} khả dụng để rút.</p>}
      </div>

      <Panel title="Lịch sử rút tiền">
        {error ? (
          <div className="space-y-3 text-center">
            <p className="text-sm font-semibold text-danger">{error}</p>
            <Button variant="light" size="sm" onClick={reload}>
              Thử lại
            </Button>
          </div>
        ) : !data && loading ? (
          <p className="py-8 text-center text-sm text-muted">Đang tải…</p>
        ) : !data?.withdrawals.length ? (
          <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">Chưa có yêu cầu rút tiền nào</p>
        ) : (
          <ul aria-label="Lịch sử rút tiền" className="divide-y-2 divide-ink/10 border-y border-line">
            {data.withdrawals.map((w) => {
              const st = withdrawStatus(w.status)
              return (
                <li key={w.id} className="flex flex-wrap items-center gap-3 py-4">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="tabular-nums font-semibold">{formatVND(w.amount)}</p>
                    <p className="text-xs text-muted">
                      {w.bankName} · {w.accountNo} · {w.accountName} · gửi {fmtTime(w.createdAt)}
                      {w.processedAt && ` · xử lý ${fmtTime(w.processedAt)}`}
                    </p>
                    {w.status === 'rejected' && w.note && <p className="mt-1 text-xs font-semibold text-danger">Lý do: {w.note}</p>}
                  </div>
                  <Stamp tone={st.tone}>{st.label}</Stamp>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
    </div>
  )
}
