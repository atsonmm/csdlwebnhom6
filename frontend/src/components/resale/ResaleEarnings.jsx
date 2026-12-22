import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useResaleEarnings } from '@/hooks/useResale'
import { WithdrawDialog, MIN_WITHDRAW, fmtTime, withdrawStatus } from '@/pages/Organizer/components/WithdrawalsView'
import { Stamp } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { formatVND } from '@/utils/format'

const LEDGER = {
  held: { label: 'Đang giữ', tone: 'amber' },
  settled: { label: 'Rút được', tone: 'forest' },
  void: { label: 'Không tính', tone: 'muted' },
}

function Stat({ label, value, note, dark }) {
  return (
    <div className={`rounded-sm border border-line px-4 py-3 ${dark ? 'bg-ok text-bg' : 'bg-surface'}`}>
      <p className="text-xs font-bold">{label}</p>
      <p className="font-display text-2xl font-medium tabular-nums">{formatVND(value)}</p>
      <p className={`text-[11px] ${dark ? 'text-bg/70' : 'text-muted'}`}>{note}</p>
    </div>
  )
}

/**
 * Tiền bán lại vé (escrow): sàn giữ tiền người mua lại tới khi sự kiện diễn xong, rồi người bán rút về ngân hàng.
 * GET /resale/earnings → { balance:{held,settled,pending,paid,available}, ledger, withdrawals }; POST /resale/withdrawals.
 */
export default function ResaleEarnings() {
  const { t: tr } = useTranslation()
  const toast = useToast()
  const { data, loading, error, reload } = useResaleEarnings()
  const [open, setOpen] = useState(false)
  const b = data?.balance

  if (error && !data) {
    return (
      <p className="rounded-sm border border-danger bg-danger/10 p-4 text-sm">
        {error}{' '}
        <button type="button" className="font-bold underline" onClick={reload}>
          {tr('Thử lại')}
        </button>
      </p>
    )
  }
  if (loading && !data) return <p className="text-sm text-muted">{tr('Đang tải…')}</p>

  return (
    <section aria-label={tr('Tiền bán lại vé')} className="space-y-4">
      <h2 className="font-display text-2xl font-medium">{tr('Tiền bán lại vé')}</h2>
      <p className="max-w-2xl text-sm text-muted">
        {tr('Khi có người mua, sàn giữ tiền và chỉ giải ngân cho bạn sau khi sự kiện diễn xong. Đơn bị hoàn hoặc sự kiện bị huỷ thì không có tiền về.')}
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat dark label={tr('Rút được')} value={b?.available ?? 0} note={tr('đã quyết toán, chưa rút')} />
        <Stat label={tr('Đang giữ')} value={b?.held ?? 0} note={tr('chờ sự kiện diễn xong')} />
        <Stat label={tr('Chờ duyệt')} value={b?.pending ?? 0} note={tr('yêu cầu đang chờ sàn chuyển')} />
        <Stat label={tr('Đã chuyển')} value={b?.paid ?? 0} note={tr('đã về ngân hàng của bạn')} />
      </div>
      <div>
        <Button variant="accent" disabled={!b || b.available < MIN_WITHDRAW} onClick={() => setOpen(true)}>
          {tr('Rút về ngân hàng')}
        </Button>
        {b && b.available < MIN_WITHDRAW && (
          <p className="mt-2 text-xs text-muted">{tr('Cần tối thiểu {{min}} có thể rút.', { min: formatVND(MIN_WITHDRAW) })}</p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-bold">{tr('Sổ tiền')}</h3>
          {!data?.ledger.length ? (
            <p className="rounded-sm border border-dashed border-line py-6 text-center text-sm text-muted">{tr('Chưa có khoản nào.')}</p>
          ) : (
            <ul aria-label={tr('Sổ tiền')} className="divide-y divide-ink/10 border-y border-line">
              {data.ledger.map((e) => {
                const st = LEDGER[e.status] || LEDGER.void
                return (
                  <li key={e.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{e.eventTitle}</p>
                      <p className="text-xs text-muted">
                        {tr('{{qty}} vé · giá {{gross}} − phí {{fee}}', { qty: e.qty, gross: formatVND(e.gross), fee: formatVND(e.fee) })} · {fmtTime(e.createdAt)}
                      </p>
                    </div>
                    <span className={`tabular-nums font-semibold ${e.status === 'void' ? 'text-muted line-through' : ''}`}>{formatVND(e.net)}</span>
                    <Stamp tone={st.tone}>{tr(st.label)}</Stamp>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <div>
          <h3 className="mb-2 text-sm font-bold">{tr('Lịch sử rút tiền')}</h3>
          {!data?.withdrawals.length ? (
            <p className="rounded-sm border border-dashed border-line py-6 text-center text-sm text-muted">{tr('Chưa có yêu cầu rút tiền nào.')}</p>
          ) : (
            <ul aria-label={tr('Lịch sử rút tiền')} className="divide-y divide-ink/10 border-y border-line">
              {data.withdrawals.map((w) => {
                const st = withdrawStatus(w.status)
                return (
                  <li key={w.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="tabular-nums text-sm font-semibold">{formatVND(w.amount)}</p>
                      <p className="text-xs text-muted">
                        {w.bankName} · {w.accountNo} · {fmtTime(w.createdAt)}
                      </p>
                      {w.status === 'rejected' && w.note && <p className="text-xs font-semibold text-danger">{tr('Lý do:')} {w.note}</p>}
                    </div>
                    <Stamp tone={st.tone}>{tr(st.label)}</Stamp>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {open && (
        <WithdrawDialog
          available={b?.available ?? 0}
          endpoint="/resale/withdrawals"
          onClose={() => setOpen(false)}
          onDone={(res) => {
            reload()
            if (res) {
              setOpen(false)
              toast(tr('Đã gửi yêu cầu rút tiền'))
            }
          }}
        />
      )}
    </section>
  )
}
