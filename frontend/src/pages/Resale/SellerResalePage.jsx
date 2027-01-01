import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Loader2, Repeat } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AccountLayout from '@/components/layout/AccountLayout'
import { useAuth } from '@/context/AuthProvider'
import { priceError, tierColor, toPrice, useResaleMine } from '@/hooks/useResale'
import LoginGate from '@/components/auth/LoginGate'
import ChangePriceDialog from '@/components/resale/ChangePriceDialog'
import ResaleEarnings from '@/components/resale/ResaleEarnings'
import ResaleListingCard, { showLabel } from '@/components/resale/ResaleListingCard'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import { useToast } from '@/components/common/Toast'
import { slugPath } from '@/utils/eventFormat'
import { formatVND, seatCode } from '@/utils/format'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '@/hooks/usePageTitle'

const inputCls = 'h-11 md:h-10 w-full rounded-sm border border-line bg-white px-3 text-sm outline-none transition focus:border-accent'

const MAX_PER_LISTING = 10 // máy chủ nhận tối đa 10 vé mỗi tin
const LOW_PRICE_RATIO = 0.5 // giá dưới một nửa giá gốc → cảnh báo "kiểm tra lại" (tránh bấm nhầm / bán vội)

/**
 * Hộp xác nhận TRƯỚC khi đăng bán (chưa gọi API): tóm tắt vé, giá, phí, số tiền thực nhận; phải tích hai ô "Tôi hiểu" mới
 * xác nhận được. "Quay lại sửa" / Esc / bấm nền = đóng, giữ nguyên form.
 */
function ConfirmListingDialog({ group: g, tickets, price, face, feePct, cutoffHours, allowPartial, busy, onConfirm, onClose }) {
  const { t: tr } = useTranslation()
  const [hideQr, setHideQr] = useState(false)
  const [cancelQr, setCancelQr] = useState(false)
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, busy])
  const fee = Math.floor((price * feePct) / 100)
  const net = price - fee
  const low = price < face * LOW_PRICE_RATIO
  const label = (t, i) => (t.seat ? tr('Ghế {{v0}}', { v0: seatCode(t.seat) }) : tr('Vé {{v0}}', { v0: i + 1 }))
  return (
    <div className="fixed inset-0 z-[65] grid place-items-center bg-ink/60 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={tr('Xác nhận đăng bán')} className="max-h-[92vh] w-full max-w-md animate-pop overflow-y-auto rounded-sm border border-line bg-surface text-ink">
        <div className="border-b border-line px-5 pb-3 pt-4">
          <p className="text-[11px] font-semibold tracking-[0.1em] text-accent uppercase">{tr('XÁC NHẬN ĐĂNG BÁN')}</p>
          <h2 className="mt-1 font-display text-xl font-medium leading-tight">{g.title}</h2>
          <p className="mt-1 text-sm text-muted">
            {g.tierName} · {showLabel(g.start, g.startTime)}
          </p>
        </div>
        <div className="space-y-3 px-5 py-4 text-sm">
          <p>
            {tickets.map(label).join(', ')} <span className="text-muted">({tickets.length} {tr('vé')})</span>
          </p>
          <dl className="space-y-1">
            <div className="flex justify-between"><dt className="text-muted">{tr('Giá bán mỗi vé')}</dt><dd className="font-semibold tabular-nums">{formatVND(price)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">{tr('Giá gốc')}</dt><dd className="tabular-nums">{formatVND(face)}</dd></div>
            {feePct > 0 && <div className="flex justify-between"><dt className="text-muted">{tr('Phí nền tảng {{pct}}%', { pct: feePct })}</dt><dd className="tabular-nums">−{formatVND(fee)}</dd></div>}
            <div className="flex justify-between border-t border-line pt-2 font-bold"><dt>{tr('Bạn nhận được mỗi vé')}</dt><dd className="tabular-nums text-ok">{formatVND(net)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">{tr('Tổng bạn nhận nếu bán hết')}</dt><dd className="tabular-nums">{formatVND(net * tickets.length)}</dd></div>
          </dl>
          <p className="text-xs text-muted">
            {allowPartial ? tr('Người mua có thể mua một phần số vé trong tin.') : tr('Người mua phải mua cả tin.')} {tr('Chỉ đăng bán được trước giờ diễn ít nhất {{h}} giờ.', { h: cutoffHours })}
          </p>
          {low && (
            <p role="alert" className="rounded-sm bg-danger/10 px-3 py-2 font-semibold text-danger">
              {tr('Giá thấp hơn một nửa giá gốc — kiểm tra lại trước khi đăng.')}
            </p>
          )}
          <label className="flex cursor-pointer items-start gap-2">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-ink" checked={hideQr} onChange={(e) => setHideQr(e.target.checked)} />
            <span>{tr('Tôi hiểu mã QR của các vé này sẽ bị ẩn cho tới khi bán hoặc gỡ tin.')}</span>
          </label>
          <label className="flex cursor-pointer items-start gap-2">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-ink" checked={cancelQr} onChange={(e) => setCancelQr(e.target.checked)} />
            <span>{tr('Tôi hiểu khi có người mua, mã QR cũ của tôi bị huỷ và không lấy lại được.')}</span>
          </label>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-line p-4 sm:flex-row sm:justify-end">
          <Button variant="light" disabled={busy} onClick={onClose}>
            {tr('Quay lại sửa')}
          </Button>
          <Button variant="accent" disabled={busy || !hideQr || !cancelQr} onClick={onConfirm}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            {tr('Xác nhận đăng bán')}
          </Button>
        </div>
      </div>
    </div>
  )
}

/**
 * Hộp xác nhận TRƯỚC khi gỡ tin đang bán (chưa gọi API): nêu rõ hậu quả, phải tích ô "Tôi hiểu" mới gỡ được.
 * "Giữ tin" / Esc / bấm nền = đóng, tin giữ nguyên.
 */
function ConfirmCancelDialog({ listing: l, busy, onConfirm, onClose }) {
  const { t: tr } = useTranslation()
  const [understood, setUnderstood] = useState(false)
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, busy])
  return (
    <div className="fixed inset-0 z-[65] grid place-items-center bg-ink/60 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={tr('Xác nhận gỡ tin')} className="w-full max-w-md animate-pop rounded-sm border border-line bg-surface text-ink">
        <div className="border-b border-line px-5 pb-3 pt-4">
          <p className="text-[11px] font-semibold tracking-[0.1em] text-danger uppercase">{tr('XÁC NHẬN GỠ TIN')}</p>
          <h2 className="mt-1 font-display text-xl font-medium leading-tight">{l.title}</h2>
          <p className="mt-1 text-sm text-muted">
            {l.tier.name} · {showLabel(l.start, l.startTime)} · {l.id}
          </p>
        </div>
        <div className="space-y-3 px-5 py-4 text-sm">
          <p>
            {tr('Gỡ tin {{qty}} vé, giá {{price}}/vé.', { qty: l.qty, price: formatVND(l.price) })}{' '}
            {tr('Người đang giữ chỗ để mua sẽ bị nhả đơn, và tin này không đăng lại được — bạn phải tạo tin mới.')}
          </p>
          {l.heldQty > 0 && (
            <p role="alert" className="rounded-sm bg-danger/10 px-3 py-2 font-semibold text-danger">
              {tr('Đang có {{n}} vé được người mua giữ chỗ để thanh toán — gỡ lúc này sẽ cắt ngang đơn của họ.', { n: l.heldQty })}
            </p>
          )}
          <label className="flex cursor-pointer items-start gap-2">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-ink" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
            <span>{tr('Tôi hiểu tin sẽ bị gỡ và người đang giữ chỗ sẽ mất lượt mua.')}</span>
          </label>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-line p-4 sm:flex-row sm:justify-end">
          <Button variant="light" disabled={busy} onClick={onClose}>
            {tr('Giữ tin')}
          </Button>
          <Button variant="accent" disabled={busy || !understood} onClick={onConfirm}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            {tr('Xác nhận gỡ tin')}
          </Button>
        </div>
      </div>
    </div>
  )
}

/** Form đăng bán cho MỘT nhóm vé (cùng sự kiện, suất, hạng). preselect: mã vé tích sẵn (khách bấm "Bán lại vé này" trên vé) */
function GroupForm({ group: g, feePct = 0, cutoffHours = 2, preselect, onSubmit }) {
  const { t: tr } = useTranslation()
  const face = Math.min(...g.tickets.map((t) => t.price))
  const [picked, setPicked] = useState(() => new Set(g.tickets.filter((t) => t.code === preselect).map((t) => t.code)))
  const formRef = useRef(null)
  useEffect(() => {
    if (g.tickets.some((t) => t.code === preselect)) formRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ cuộn một lần lúc mở trang
  }, [])
  const [price, setPrice] = useState(String(face))
  const [allowPartial, setAllowPartial] = useState(true)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const value = toPrice(price)
  const err = priceError(value, face)
  const net = value - Math.floor((value * feePct) / 100) // người bán nhận (phí làm tròn xuống như máy chủ)
  const n = picked.size

  const toggle = (code) =>
    setPicked((s) => {
      const next = new Set(s)
      if (next.has(code)) next.delete(code)
      else if (next.size < MAX_PER_LISTING) next.add(code)
      return next
    })
  const pickedTickets = g.tickets.filter((t) => picked.has(t.code))
  // Bấm "Đăng bán" chỉ MỞ hộp xác nhận; chỉ khi người bán xác nhận mới gọi API (tránh bấm nhầm / bán vội)
  const submit = (e) => {
    e.preventDefault()
    if (n > 0 && !err) setConfirming(true)
  }
  const confirm = async () => {
    setBusy(true)
    try {
      await onSubmit({ ticketCodes: pickedTickets.map((t) => t.code), price: value, allowPartial })
      setPicked(new Set())
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }
  const label = `${g.tierName} · ${g.title}`
  return (
    <form ref={formRef} aria-label={tr('Đăng bán {{label}}', { label })} onSubmit={submit} className="rounded-sm border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span aria-hidden className="mt-1.5 size-3.5 shrink-0 rounded-full border border-line" style={{ background: tierColor({ id: g.tierId, color: g.color }) }} />
        <div className="min-w-0">
          <Link to={slugPath(g.slug)} className="text-lg leading-tight hover:text-accent font-semibold">
            {g.title}
          </Link>
          <p className="text-sm text-muted">
            {g.tierName} · {showLabel(g.start, g.startTime)} · {g.venue} {tr('· giá gốc')} <b className="text-ink">{formatVND(face)}</b>
          </p>
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {g.tickets.map((t, i) => (
          <li key={t.code}>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border border-line bg-white px-3 py-1.5 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent/10">
              <input type="checkbox" className="size-4 accent-ink" checked={picked.has(t.code)} disabled={n >= MAX_PER_LISTING && !picked.has(t.code)} onChange={() => toggle(t.code)} aria-label={tr('Chọn vé {{v0}}', { v0: i + 1 })} />
              {t.seat ? tr('Ghế {{v0}}', { v0: seatCode(t.seat) }) : tr('Vé {{v0}}', { v0: i + 1 })}
              <span className="tabular-nums text-xs text-muted">{t.code}</span>
            </label>
          </li>
        ))}
      </ul>
      {g.tickets.length > MAX_PER_LISTING && <p className="mt-2 text-xs text-muted">{tr('Mỗi tin bán tối đa {{n}} vé.', { n: MAX_PER_LISTING })}</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,220px)_auto_1fr] sm:items-end">
        <label className="block">
          <span className="mb-1 block text-xs font-bold">{tr('Giá bán mỗi vé')}</span>
          <input aria-label={tr('Giá bán mỗi vé')} inputMode="numeric" className={`${inputCls} text-right tabular-nums`} value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <label className="flex h-11 items-center md:h-10 gap-2 text-sm font-semibold">
          <input type="checkbox" className="size-4 accent-ink" checked={allowPartial} onChange={(e) => setAllowPartial(e.target.checked)} aria-label={tr('Cho mua lẻ')} />
          {tr('Cho mua lẻ')}
        </label>
        <Button type="submit" variant="accent" disabled={n === 0 || Boolean(err)} className="sm:justify-self-end">
          {n === 0 ? tr('Chọn vé để đăng bán') : tr('Đăng bán {{n}} vé', { n })}
        </Button>
      </div>
      {err && value > 0 && <p className="mt-2 text-sm font-semibold text-danger">{err}</p>}
      {!err && value > 0 && feePct > 0 && (
        <p className="mt-2 text-sm">
          {tr('Bạn nhận được')} <b className="tabular-nums">{formatVND(net)}</b> {tr('mỗi vé sau phí {{pct}}%', { pct: feePct })}
        </p>
      )}
      <p className="mt-1 text-xs text-muted">
        {allowPartial ? tr('Người mua có thể mua một phần số vé trong tin.') : tr('Người mua phải mua cả tin.')} {tr('Vé đang đăng bán sẽ tạm ẩn mã QR cho tới khi bán hoặc gỡ tin.')} {tr('Chỉ đăng bán được trước giờ diễn ít nhất {{h}} giờ.', { h: cutoffHours })}
      </p>
      {confirming && (
        <ConfirmListingDialog
          group={g}
          tickets={pickedTickets}
          price={value}
          face={face}
          feePct={feePct}
          cutoffHours={cutoffHours}
          allowPartial={allowPartial}
          busy={busy}
          onConfirm={confirm}
          onClose={() => setConfirming(false)}
        />
      )}
    </form>
  )
}

/** Lối sang trang vé đang bán lại, cho người vào đây để mua */
function BuyLink() {
  const { t } = useTranslation()
  return (
    <Link to="/ve-ban-lai" className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent underline-offset-4 hover:underline">
      {t('Mua vé bán lại')} <ArrowRight aria-hidden className="size-4" />
    </Link>
  )
}

/** Trang /ban-lai-ve — người bán: vé có thể bán lại, tin đang bán, tin đã đóng, tiền đã nhận */
export default function SellerResalePage() {
  const { t: tr } = useTranslation()
  usePageTitle(tr('Bán lại vé'))
  const { user, ready } = useAuth()
  const { data, loading, error, reload, createListing, changePrice, cancelListing } = useResaleMine(Boolean(user))
  const toast = useToast()
  const navigate = useNavigate()
  const wanted = useLocation().state?.ticket // mã vé khách vừa bấm "Bán lại vé này"
  const [cancelling, setCancelling] = useState(null) // tin đang chờ xác nhận gỡ
  const [pricing, setPricing] = useState(null) // tin đang đổi giá
  const [cancelBusy, setCancelBusy] = useState(false)

  if (!ready) return <Container className="py-20 text-center text-sm text-muted">{tr('Đang tải…')}</Container>
  if (!user) {
    return (
      <Container className="py-12">
        <LoginGate title={tr('Đăng nhập để bán lại vé')} desc={tr('Bạn đăng bán được vé đã mua trong tài khoản, giá không cao hơn giá gốc.')} />
        <p className="text-center"><BuyLink /></p>
      </Container>
    )
  }

  const run = async (fn, ok) => {
    try {
      await fn()
      toast(ok)
    } catch (err) {
      toast(err.message)
    }
  }
  const sell = async (body) => {
    await createListing(body)
    if (wanted) navigate('.', { replace: true, state: null }) // đã đăng: tải lại trang không chọn lại vé cũ
  }
  const open = (data?.listings || []).filter((l) => l.status === 'listed')
  const done = (data?.listings || []).filter((l) => l.status !== 'listed')

  return (
    <AccountLayout title={tr('Bán lại vé')}>
      <div className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.1em] text-accent uppercase">
              <Repeat className="size-3.5" /> {tr('CHỢ VÉ SANG TAY')}
            </p>
            <p className="mt-2 max-w-xl text-sm text-muted">
              {tr('Bận đột xuất? Đăng bán vé với giá không cao hơn giá gốc. Khi có người mua, mã QR cũ của bạn bị huỷ và người mua nhận mã mới.')}
            </p>
            <BuyLink />
          </div>
          <div className="rounded-sm border border-line bg-ok px-5 py-3 text-bg">
            <p className="text-xs font-bold">{tr('Tổng bán lại (kể cả phần đang giữ)')}</p>
            <p className="font-display text-2xl font-medium">{formatVND(data?.earnedTotal ?? 0)}</p>
          </div>
        </div>

        {loading && !data ? (
          <p className="text-sm text-muted">{tr('Đang tải…')}</p>
        ) : error ? (
          <div className="rounded-sm border border-danger bg-danger/10 p-4 text-sm">
            {error}{' '}
            <button type="button" className="font-bold underline" onClick={reload}>
              {tr('Thử lại')}
            </button>
          </div>
        ) : (
          <>
            <section className="space-y-3">
              <h2 className="font-display text-2xl font-medium">{tr('Vé có thể bán lại')}</h2>
              {wanted && !data.eligible.some((g) => g.tickets.some((t) => t.code === wanted)) && (
                <p role="alert" className="rounded-sm border border-danger bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
                  {tr('Vé bạn vừa chọn hiện không bán lại được: có thể vé đã đăng bán, đã vào cổng hoặc suất diễn sắp bắt đầu.')}
                </p>
              )}
              {data.eligible.length === 0 ? (
                <p className="rounded-sm border border-dashed border-line p-6 text-center text-sm text-muted">
                  {tr('Bạn chưa có vé nào bán lại được (vé chưa soát, suất chưa diễn, chưa đăng bán).')}
                </p>
              ) : (
                data.eligible.map((g) => (
                  <GroupForm key={`${g.slug}|${g.showId}|${g.tierId}`} group={g} feePct={data?.feePct} cutoffHours={data?.cutoffHours} preselect={wanted} onSubmit={(body) => run(() => sell(body), tr('Đã đăng bán vé'))} />
                ))
              )}
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl font-medium">{tr('Tin đang bán')}</h2>
              {open.length === 0 ? (
                <p className="text-sm text-muted">{tr('Chưa có tin nào đang bán.')}</p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {open.map((l) => (
                    <div key={l.id} className="flex flex-col">
                      <p className="mb-1.5 truncate text-sm font-semibold">{l.title}</p>
                      <ResaleListingCard
                        listing={l}
                        action={
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              aria-label={tr('Sửa giá tin {{id}}', { id: l.id })}
                              onClick={() => setPricing(l)}
                              className="h-11 rounded-sm border border-line font-bold transition hover:border-ink"
                            >
                              {tr('Sửa giá')}
                            </button>
                            <button
                              type="button"
                              aria-label={tr('Gỡ tin {{id}}', { id: l.id })}
                              onClick={() => setCancelling(l)}
                              className="h-11 rounded-sm border border-danger font-bold text-danger transition hover:bg-danger hover:text-white"
                            >
                              {tr('Gỡ tin')}
                            </button>
                          </div>
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>

            <ResaleEarnings />

            {done.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-display text-2xl font-medium">{tr('Đã bán / đã đóng')}</h2>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {done.map((l) => (
                    <div key={l.id} className="flex flex-col">
                      <p className="mb-1.5 truncate text-sm font-semibold">{l.title}</p>
                      <ResaleListingCard listing={l} />
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
        {pricing && (
          <ChangePriceDialog
            listing={pricing}
            onClose={() => setPricing(null)}
            onSave={async (price) => {
              await changePrice(pricing.id, price)
              toast(tr('Đã đổi giá tin'))
            }}
          />
        )}
        {cancelling && (
          <ConfirmCancelDialog
            listing={cancelling}
            busy={cancelBusy}
            onClose={() => setCancelling(null)}
            onConfirm={async () => {
              setCancelBusy(true)
              await run(() => cancelListing(cancelling.id), tr('Đã gỡ tin, vé đã mở khoá'))
              setCancelBusy(false)
              setCancelling(null)
            }}
          />
        )}
      </div>
    </AccountLayout>
  )
}
