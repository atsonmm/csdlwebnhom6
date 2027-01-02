import { useCallback, useEffect, useState } from 'react'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import { Panel, Stamp, StatCard } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import PayoutAccount, { masked } from './PayoutAccount'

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

const same = (s) => s

/** Một yêu cầu rút: mã, nơi nhận, các mốc thời gian, nội dung chuyển khoản để đối chiếu hoặc lý do từ chối (trang Bán lại vé truyền t để dịch) */
export function WithdrawRequest({ w, t = same }) {
  const st = withdrawStatus(w.status)
  return (
    <li className="flex flex-wrap items-start gap-3 py-4">
      <div className="min-w-0 flex-1 basis-56 space-y-1">
        <p className="font-semibold tabular-nums">
          {formatVND(w.amount)} <span className="ml-1 text-sm font-medium text-muted">{w.code}</span>
        </p>
        <p className="text-sm text-muted">
          {t('Đến')} {w.bankName} {masked(w.accountNo)} · {w.accountName}
        </p>
        <p className="text-xs text-muted">
          {t('Đã gửi')} {fmtTime(w.createdAt)}
          {w.processedAt && ` → ${w.status === 'paid' ? t('Đã chuyển') : t('Bị từ chối')} ${fmtTime(w.processedAt)}`}
        </p>
        {w.status === 'paid' && (
          <p className="text-sm">
            {t('Nội dung chuyển khoản:')} <b className="tabular-nums">{w.code.replace('-', '')}</b>
          </p>
        )}
        {w.status === 'paid' && w.note && (
          <p className="text-sm">
            {t('Mã giao dịch ngân hàng:')} <b className="break-all tabular-nums">{w.note}</b>
          </p>
        )}
        {w.status === 'rejected' && w.note && <p className="text-sm font-semibold text-danger">{t('Lý do:')} {w.note}</p>}
      </div>
      <Stamp tone={st.tone}>{t(st.label)}</Stamp>
    </li>
  )
}

/** Trang "Rút tiền" của Ban tổ chức: số dư, tài khoản nhận tiền, bảng kê theo sự kiện, lịch sử yêu cầu */
export default function WithdrawalsView({ wd, onWithdraw, onEditAccount }) {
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

      <PayoutAccount account={data.account} pending={b.pending > 0} onEdit={onEditAccount} />
      <EventStatement events={data.events || []} />

      <Panel title="Lịch sử rút tiền">
        {!data.withdrawals.length ? (
          <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">Chưa có yêu cầu rút tiền nào</p>
        ) : (
          <ul aria-label="Lịch sử rút tiền" className="divide-y divide-line border-y border-line">
            {data.withdrawals.map((w) => (
              <WithdrawRequest key={w.id} w={w} />
            ))}
          </ul>
        )}
      </Panel>

    </div>
  )
}
