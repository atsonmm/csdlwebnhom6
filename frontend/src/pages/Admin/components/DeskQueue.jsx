import { useMemo, useState } from 'react'
import { useApiQuery } from '@/hooks/useOrgOrders'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import { cn } from '@/utils/utils'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'

const LIMIT = 10 // quá nhiều việc thì chỉ hiện 10 dòng đầu, còn lại bấm "Xem thêm"
const KINDS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'approve', label: 'Duyệt sự kiện' },
  { id: 'signup', label: 'Đăng ký BTC' },
  { id: 'money', label: 'Rút tiền' },
  { id: 'refund', label: 'Hoàn tiền' },
  { id: 'abuse', label: 'Vi phạm' },
]
const TAG = {
  approve: { label: 'DUYỆT', cls: 'text-accent' },
  signup: { label: 'ĐĂNG KÝ', cls: 'text-accent' },
  money: { label: 'RÚT TIỀN', cls: 'text-[#6a4b00]' },
  refund: { label: 'HOÀN TIỀN', cls: 'text-[#6a4b00]' },
  abuse: { label: 'VI PHẠM', cls: 'text-danger' },
  stale: { label: 'Ế ĐƠN', cls: 'text-muted' },
}

const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.floor(m / 60)} giờ trước` : `${Math.floor(m / 1440)} ngày trước`
}

/**
 * Hàng đợi việc cần quyết định của Admin — gom từ 7 nguồn có sẵn (không có API riêng):
 * đăng ký Ban tổ chức, hồ sơ chờ duyệt, yêu cầu rút tiền BTC + bán lại, yêu cầu hoàn tiền đơn, tin bán lại giá thấp, sự kiện ế đơn.
 * Việc cần nhập lý do (từ chối, gỡ tin) mở sang màn tương ứng; việc một chạm (Duyệt, Đã chuyển tiền bán lại) làm ngay tại dòng;
 * chuyển tiền cho BTC cần quét mã QR nên mở sang mục Rút tiền.
 */
export function useDeskQueue({ pending, stale, refresh }) {
  const btc = useApiQuery('/admin/withdrawals', { status: 'pending', r: refresh })
  const resale = useApiQuery('/admin/resale-withdrawals', { status: 'pending', r: refresh })
  const refund = useApiQuery('/admin/refund-requests', { status: 'pending', r: refresh })
  const low = useApiQuery('/admin/resale-listings', { flag: 'low', status: 'listed', r: refresh })
  const signup = useApiQuery('/admin/organizer-applications', { status: 'pending', r: refresh })
  const items = useMemo(() => {
    const out = []
    for (const a of signup.data?.applications || []) out.push({ key: `a${a.id}`, kind: 'signup', a })
    for (const p of pending) out.push({ key: `e${p.id}`, kind: 'approve', event: p })
    for (const w of btc.data?.withdrawals || []) out.push({ key: `w${w.id}`, kind: 'money', w, scope: 'btc' })
    for (const w of resale.data?.withdrawals || []) out.push({ key: `r${w.id}`, kind: 'money', w, scope: 'resale' })
    for (const w of refund.data?.refunds || []) out.push({ key: `f${w.id}`, kind: 'refund', w })
    for (const l of low.data?.listings || []) out.push({ key: `l${l.id}`, kind: 'abuse', l })
    for (const e of stale) out.push({ key: `s${e.id}`, kind: 'stale', e })
    return out
  }, [pending, stale, signup.data, btc.data, resale.data, refund.data, low.data])
  const loading = !signup.data || !btc.data || !resale.data || !refund.data || !low.data
  const error = signup.error || btc.error || resale.error || refund.error || low.error
  const reload = () => {
    signup.reload()
    btc.reload()
    resale.reload()
    refund.reload()
    low.reload()
  }
  return { items, loading, error, reload }
}

function Row({ it, onPreview, onDecideEvent, onGo, onDone }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const tag = TAG[it.kind]

  const pay = async () => {
    setBusy(true)
    try {
      await api(`/admin/resale-withdrawals/${it.w.id}/decide`, { method: 'POST', body: { decision: 'paid' } })
      toast(`Đã đánh dấu chuyển ${formatVND(it.w.amount)}`)
    } catch (err) {
      toast(err.message)
    }
    setBusy(false)
    onDone()
  }

  let title, sub, actions
  if (it.kind === 'approve') {
    const p = it.event
    title = p.title
    sub = `${p.venue}, ${p.city} · ${p.date.split('-').reverse().join('/')} · ${p.orgName} · gửi ${ago(p.createdAt)}`
    actions = (
      <>
        <Button size="sm" variant="light" onClick={() => onPreview(p.id)}>
          Xem trước
        </Button>
        <Button size="sm" variant="accent" disabled={busy} onClick={async () => { setBusy(true); await onDecideEvent(p, 'approve', ''); setBusy(false) }}>
          Duyệt
        </Button>
      </>
    )
  } else if (it.kind === 'signup') {
    const a = it.a
    title = a.orgName
    sub = `${a.kind === 'company' ? 'Doanh nghiệp' : 'Cá nhân'} · ${a.contactName} · gửi ${ago(a.createdAt)}${a.warnings.length ? ` · ${a.warnings.length} điểm cần xem` : ''}`
    actions = (
      <Button size="sm" variant="light" onClick={() => onGo('people', 'applications')}>
        Xem hồ sơ
      </Button>
    )
  } else if (it.kind === 'money') {
    const w = it.w
    title = `${formatVND(w.amount)} · ${w.orgName || w.userName}${it.scope === 'resale' ? ' (bán lại vé)' : ''}`
    sub = it.scope === 'btc'
      ? `${w.code} · ${w.bankName} · còn lại ${formatVND(w.orgAvailable)}${w.covered ? ' · hợp lệ' : ' · KHÔNG ĐỦ SỐ DƯ'}`
      : `${w.bankName} · khả dụng ${formatVND(w.userAvailable)}`
    actions = it.scope === 'btc' ? (
      <Button size="sm" variant="accent" onClick={() => onGo('money', 'withdrawals')}>
        Xử lý
      </Button>
    ) : (
      <>
        <Button size="sm" variant="light" onClick={() => onGo('money', 'withdrawals')}>
          Từ chối…
        </Button>
        <Button size="sm" variant="accent" disabled={busy} onClick={pay}>
          {busy ? 'Đang lưu…' : 'Đã chuyển'}
        </Button>
      </>
    )
  } else if (it.kind === 'refund') {
    const w = it.w
    title = `${formatVND(w.amount)} · đơn ${w.orderId} · ${w.userName}`
    sub = `${w.eventTitle} · gửi ${ago(w.createdAt)}`
    actions = (
      <Button size="sm" variant="accent" onClick={() => onGo('money', 'refunds')}>
        Xử lý
      </Button>
    )
  } else if (it.kind === 'abuse') {
    const l = it.l
    title = `Tin bán lại ${l.id} · ${l.eventTitle}`
    sub = `${formatVND(l.price)} = ${Math.round((l.price / l.facePrice) * 100)}% giá gốc · ${l.qty} vé · ${l.sellerName}`
    actions = (
      <Button size="sm" variant="light" className="text-danger" onClick={() => onGo('orders', 'listings')}>
        Xem & gỡ tin
      </Button>
    )
  } else {
    const e = it.e
    title = e.title
    sub = `${e.orgName || 'Sàn tự bán'} · ${e.lastSaleAt ? `đơn cuối ${ago(e.lastSaleAt)}` : 'chưa bán được vé nào'}`
    actions = (
      <Button size="sm" variant="light" onClick={() => onPreview(e.id)}>
        Xem hồ sơ
      </Button>
    )
  }

  return (
    <li className="flex flex-wrap items-center gap-3 px-5 py-3.5 hover:bg-ink/[0.025]">
      <span className={cn('w-20 text-[11px] font-semibold tracking-[0.06em]', tag.cls)}>{tag.label}</span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="truncate text-sm font-semibold">{title}</p>
        <p className="truncate text-xs text-muted">{sub}</p>
      </div>
      <div className="flex gap-2">{actions}</div>
    </li>
  )
}

/** Cột chính của Bàn làm việc: danh sách việc cần xử lý, lọc theo loại */
export default function DeskQueue({ queue, onPreview, onDecideEvent, onGo }) {
  const [kind, setKind] = useState('all')
  const [more, setMore] = useState(false)
  const { items, loading, error, reload } = queue
  const filtered = kind === 'all' ? items : items.filter((i) => i.kind === kind)
  const shown = more ? filtered : filtered.slice(0, LIMIT)
  const count = (k) => (k === 'all' ? items.length : items.filter((i) => i.kind === k).length)

  return (
    <section aria-label="Cần xử lý" className="min-w-0 rounded-sm border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-5 py-3.5">
        <h2 className="mr-auto text-base font-semibold">Cần xử lý</h2>
        <div role="tablist" className="flex flex-wrap gap-1">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="tab"
              aria-selected={kind === k.id}
              onClick={() => setKind(k.id)}
              className={cn('h-11 rounded-sm md:h-7 px-2.5 text-xs font-semibold', kind === k.id ? 'bg-ink text-bg' : 'text-ink-2 hover:bg-ink/5')}
            >
              {k.label} {count(k.id)}
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <div className="space-y-3 p-8 text-center">
          <p className="text-sm font-semibold text-danger">{error}</p>
          <Button variant="light" size="sm" onClick={reload}>
            Thử lại
          </Button>
        </div>
      ) : loading ? (
        <p className="p-8 text-center text-sm text-muted">Đang tải…</p>
      ) : !shown.length ? (
        <p className="p-8 text-center text-sm text-muted">Không còn việc nào cần xử lý. Khi có hồ sơ, yêu cầu rút tiền hoặc tin đáng ngờ mới, chúng sẽ hiện ở đây.</p>
      ) : (
        <ul className="divide-y divide-ink/[0.07]">
          {shown.map((it) => (
            <Row key={it.key} it={it} onPreview={onPreview} onDecideEvent={onDecideEvent} onGo={onGo} onDone={reload} />
          ))}
        </ul>
      )}
      {!error && !loading && filtered.length > LIMIT && (
        <div className="border-t border-line px-5 py-3 text-center">
          <Button size="sm" variant="light" onClick={() => setMore(!more)}>
            {more ? 'Thu gọn' : `Xem thêm ${filtered.length - LIMIT} việc`}
          </Button>
        </div>
      )}
    </section>
  )
}
