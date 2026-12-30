import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, X } from 'lucide-react'
import { api } from '@/services/api'
import { tx } from '@/i18n'
import { formatVND } from '@/utils/format'
import { Panel, Stamp, StatCard } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { CodeStep, Steps, Summary, useMoneyCode } from '@/components/common/MoneyCode'
import PayoutAccount, { masked, PayoutDialog } from './PayoutAccount'

export const MIN_WITHDRAW = 50000

/** Nhãn trạng thái yêu cầu rút tiền (dùng chung BTC + Admin) */
export const WITHDRAW_STATUS = {
  pending: { label: 'Chờ xử lý', tone: 'amber' },
  paid: { label: 'Đã chuyển', tone: 'forest' },
  rejected: { label: 'Từ chối', tone: 'tomato' },
}
export const withdrawStatus = (s) => WITHDRAW_STATUS[s] || { label: String(s ?? '—'), tone: 'muted' }

export const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—')

/** GET /organizer/withdrawals → { data: { balance, events, account, hasPassword, withdrawals }, error, loading, reload, setData } */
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

/** Hộp rút tiền BÁN LẠI VÉ của khách (nhập tài khoản mỗi lần, xác nhận bằng mã gửi qua email). Ban tổ chức dùng OrgWithdrawDialog */
export function WithdrawDialog({ available, onClose, onDone, endpoint }) {
  const [f, setF] = useState({ amount: String(available), bankName: '', accountNo: '', accountName: '' })
  const [errors, setErrors] = useState({})
  const amount = Number(String(f.amount).replace(/\D/g, ''))
  const money = useMoneyCode({
    send: (extra) => api(endpoint, { method: 'POST', body: { amount, bankName: f.bankName.trim(), accountNo: f.accountNo.trim(), accountName: f.accountName.trim(), ...extra } }),
    onDone,
    onError: (err) => {
      setErrors({ [err.status === 400 ? fieldOf(err.message) : 'form']: err.message })
      if (err.status === 409) onDone(null) // số dư đã đổi → cha tải lại, hộp vẫn mở để báo lỗi
    },
  })
  const { busy, sent } = money
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const submit = (e) => {
    e.preventDefault()
    if (sent) return money.ready && money.confirm()
    const errs = validate(f, available)
    setErrors(errs)
    if (Object.keys(errs).length) return
    money.request()
  }

  const Err = ({ k }) => (errors[k] ? <span className="mt-1 block text-xs font-semibold text-danger">{errors[k]}</span> : null)

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form role="dialog" aria-modal="true" aria-label={tx('Rút tiền về ngân hàng')} onSubmit={submit} noValidate className="max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-sm border border-line bg-surface p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-2xl font-medium">{sent ? tx('Nhập mã xác nhận') : tx('Rút về ngân hàng')}</h2>
          <button type="button" aria-label="Đóng" onClick={onClose} disabled={busy} className="grid size-8 place-items-center rounded-full hover:bg-ink/10">
            <X className="size-4" />
          </button>
        </div>
        <Steps labels={[tx('Thông tin rút'), tx('Mã xác nhận')]} at={sent ? 1 : 0} />
        {sent && (
          <>
            <Summary rows={[[tx('Số tiền'), formatVND(amount)], [tx('Ngân hàng'), f.bankName.trim()], [tx('Số tài khoản'), f.accountNo.trim()], [tx('Tên chủ tài khoản'), f.accountName.trim()]]} />
            <CodeStep {...money.step} />
          </>
        )}
        <div hidden={Boolean(sent)} className="space-y-4">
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
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="light" onClick={sent ? money.back : onClose} disabled={busy}>
            {sent ? tx('Quay lại') : tx('Huỷ')}
          </Button>
          <Button type="submit" variant="accent" disabled={busy || (Boolean(sent) && !money.ready)}>
            {busy ? tx('Đang gửi…') : sent ? tx('Gửi yêu cầu') : tx('Gửi mã xác nhận')}
          </Button>
        </div>
      </form>
    </div>
  )
}

const COLS = 'md:grid md:grid-cols-[minmax(0,1fr)_8rem_8rem_8rem_9rem] md:items-center md:gap-4'

/** Bảng kê: số dư đến từ sự kiện nào (tổng thực nhận khớp số dư ở trên) */
function EventStatement({ events }) {
  return (
    <Panel title="Tiền theo từng sự kiện">
      {!events.length ? (
        <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">Chưa có sự kiện nào bán được vé</p>
      ) : (
        <>
          <div aria-hidden className={`hidden border-b border-line pb-2 text-xs font-semibold text-muted ${COLS}`}>
            <span>Sự kiện</span>
            <span className="text-right">Doanh thu</span>
            <span className="text-right">Phí sàn 5%</span>
            <span className="text-right">Thực nhận</span>
            <span className="text-right">Tình trạng</span>
          </div>
          <ul aria-label="Tiền theo từng sự kiện" className="divide-y divide-line">
            {events.map((e) => (
              <li key={e.eventId} className={`space-y-2 py-4 text-sm md:space-y-0 ${COLS}`}>
                <div className="min-w-0">
                  <p className="font-semibold">{e.title}</p>
                  <p className="text-xs text-muted">Diễn {fmtTime(e.lastShowAt)}</p>
                </div>
                {[['Doanh thu', formatVND(e.revenue)], ['Phí sàn 5%', `−${formatVND(e.fee)}`], ['Thực nhận', formatVND(e.net)]].map(([k, v]) => (
                  <p key={k} className="flex justify-between gap-3 tabular-nums last:font-semibold md:block md:text-right">
                    <span className="text-muted md:hidden">{k}</span>
                    <span className={k === 'Thực nhận' ? 'font-semibold' : ''}>{v}</span>
                  </p>
                ))}
                <p className="md:text-right">
                  <Stamp tone={e.state === 'settled' ? 'forest' : 'amber'}>{e.state === 'settled' ? 'Rút được' : 'Tạm giữ'}</Stamp>
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  )
}

/** Một yêu cầu rút: mã, nơi nhận, các mốc thời gian, nội dung chuyển khoản để đối chiếu hoặc lý do từ chối */
function Request({ w }) {
  const st = withdrawStatus(w.status)
  return (
    <li className="flex flex-wrap items-start gap-3 py-4">
      <div className="min-w-0 flex-1 basis-56 space-y-1">
        <p className="font-semibold tabular-nums">
          {formatVND(w.amount)} <span className="ml-1 text-sm font-medium text-muted">{w.code}</span>
        </p>
        <p className="text-sm text-muted">
          Đến {w.bankName} {masked(w.accountNo)} · {w.accountName}
        </p>
        <p className="text-xs text-muted">
          Đã gửi {fmtTime(w.createdAt)}
          {w.processedAt && ` → ${w.status === 'paid' ? 'Đã chuyển' : 'Bị từ chối'} ${fmtTime(w.processedAt)}`}
        </p>
        {w.status === 'paid' && (
          <p className="text-sm">
            Nội dung chuyển khoản: <b className="tabular-nums">{w.code.replace('-', '')}</b>
          </p>
        )}
        {w.status === 'paid' && w.note && (
          <p className="text-sm">
            Mã giao dịch ngân hàng: <b className="break-all tabular-nums">{w.note}</b>
          </p>
        )}
        {w.status === 'rejected' && w.note && <p className="text-sm font-semibold text-danger">Lý do: {w.note}</p>}
      </div>
      <Stamp tone={st.tone}>{st.label}</Stamp>
    </li>
  )
}

/** Trang "Rút tiền" của Ban tổ chức: số dư, tài khoản nhận tiền, bảng kê theo sự kiện, lịch sử yêu cầu */
export default function WithdrawalsView({ wd, onWithdraw, onAccountSaved }) {
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const { data, error, loading, reload } = wd
  const b = data?.balance
  const why = !b ? '' : !data.account ? 'Thêm tài khoản nhận tiền trước khi rút.' : b.available < MIN_WITHDRAW ? `Cần tối thiểu ${formatVND(MIN_WITHDRAW)} khả dụng để rút.` : ''

  if (error)
    return (
      <Panel title="Rút tiền">
        <div className="space-y-3 text-center">
          <p className="text-sm font-semibold text-danger">{error}</p>
          <Button variant="light" size="sm" onClick={reload}>
            Thử lại
          </Button>
        </div>
      </Panel>
    )
  if (!data) return loading ? <p className="py-8 text-center text-sm text-muted">Đang tải…</p> : null

  return (
    <div className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard tone="forest" eyebrow="Số dư khả dụng" value={formatVND(b.available)} note="rút được ngay" />
        <StatCard eyebrow="Đang tạm giữ" value={formatVND(b.held)} note="rút được sau khi sự kiện diễn xong" />
        <StatCard eyebrow="Chờ duyệt" value={formatVND(b.pending)} note="yêu cầu đang chờ sàn chuyển" />
        <StatCard tone="cobalt" eyebrow="Đã chuyển" value={formatVND(b.paid)} note={`trên tổng ${formatVND(b.settledNet)} đã quyết toán`} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="accent" size="lg" disabled={Boolean(why)} onClick={onWithdraw}>
          Rút về ngân hàng
        </Button>
        {why && <p className="text-sm text-muted">{why}</p>}
      </div>

      <PayoutAccount account={data.account} pending={b.pending > 0} onEdit={() => setEditing(true)} />
      <EventStatement events={data.events || []} />

      <Panel title="Lịch sử rút tiền">
        {!data.withdrawals.length ? (
          <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">Chưa có yêu cầu rút tiền nào</p>
        ) : (
          <ul aria-label="Lịch sử rút tiền" className="divide-y divide-line border-y border-line">
            {data.withdrawals.map((w) => (
              <Request key={w.id} w={w} />
            ))}
          </ul>
        )}
      </Panel>

      {editing && (
        <PayoutDialog
          account={data.account}
          hasPassword={data.hasPassword}
          onClose={() => setEditing(false)}
          onSaved={(r) => {
            setEditing(false)
            wd.setData((d) => ({ ...d, ...r }))
            onAccountSaved?.()
            toast('Đã lưu tài khoản nhận tiền')
          }}
        />
      )}
    </div>
  )
}
