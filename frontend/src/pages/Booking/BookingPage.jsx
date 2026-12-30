import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Clock } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { MAX_PER_ORDER } from '@/constants/rules'
import { useEvent } from '@/hooks/useEvent'
import { useEventQueue } from '@/hooks/useEventQueue'
import { useEventStock } from '@/hooks/useEventStock'
import { LAYOUT_LABEL, slugPath } from '@/utils/eventFormat'
import { useMap } from '@/hooks/useMap'
import { holdOrder, rememberPick } from '@/services/checkout'
import { useAuth } from '@/context/AuthProvider'
import LoginGate from '@/components/auth/LoginGate'
import ActiveHoldGate from '@/components/booking/ActiveHoldGate'
import PickTimer from '@/components/booking/PickTimer'
import WaitingRoom from '@/components/booking/WaitingRoom'
import { ShowPicker, Steps, Summary } from '@/components/booking/BookingParts'
import FullscreenPicker from '@/components/booking/FullscreenPicker'
import { ListPicker, PriceLegend, SeatMapArea, SeatSelection, ZoneMapArea, ZoneSelection } from '@/components/booking/TicketPickers'
import VenueMap, { VenueLegend } from '@/components/booking/VenueMap'
import ZoneDialog from '@/components/booking/ZoneDialog'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import LoadFailed from '@/components/common/LoadFailed'
import { useToast } from '@/components/common/Toast'
import NotFoundPage from '../NotFound/NotFoundPage'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '@/hooks/usePageTitle'


/* ==================== Luồng đặt vé cho một suất diễn ==================== */
function Booking({ event: baseEvent, map, show, onShowChange, timer, onBack, onTurnLost }) {
  const { t: tr } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const { event: stockEvent, unavailableSeats, loaded, refresh } = useEventStock(baseEvent, show.id)
  const maxPerOrder = stockEvent.maxPerOrder ?? MAX_PER_ORDER // máy chủ quyết (backend/app/rules.py)
  // Hạn mức theo TÀI KHOẢN (chống phe vé): max của hạng trừ số vé đã mua ở suất này (held từ API availability)
  const event = useMemo(() => ({
    ...stockEvent,
    tiers: stockEvent.tiers.map((t) => {
      const cap = Math.min(t.max, maxPerOrder)
      const held = t.held ?? 0
      return { ...t, cap, held, max: Math.max(0, cap - held), quotaFull: held >= cap }
    }),
  }), [stockEvent, maxPerOrder])
  const layout = event.layout

  const [qty, setQty] = useState({}) // bán theo loại vé / khu: { tierId: số lượng }
  const [seats, setSeats] = useState([]) // bán theo ghế: [seatId]
  const [activeZone, setActiveZone] = useState(null)
  const [hoverGroup, setHoverGroup] = useState(null) // nhóm giá đang rê chuột ở bảng giá
  const [focusGroup, setFocusGroup] = useState(null) // nhóm giá đang chọn xem (bấm)
  const [holding, setHolding] = useState(false) // đang gọi API giữ chỗ

  const vector = map?.format === 'vector' // sơ đồ vector (0014): khu đứng + khu ngồi bấm trực tiếp trên sơ đồ
  const seatById = useMemo(() => (map?.seats ? new Map(map.seats.map((s) => [s.id, s])) : null), [map])
  // hạng bán theo ghế (sự kiện "seats" hoặc phần ghế của sự kiện "mixed") / theo số lượng (loại vé, khu đứng)
  const isSeated = (t) => layout === 'seats' || t.seated
  const standingTiers = useMemo(() => event.tiers.filter((t) => !isSeated(t)), [event.tiers, layout]) // eslint-disable-line react-hooks/exhaustive-deps
  const hasSeats = event.tiers.some(isSeated)

  /* ---------- Dòng vé trong đơn ---------- */
  const lines = useMemo(() => {
    const seatLines = event.tiers
      .filter(isSeated)
      .map((t) => {
        const chosen = seats.map((id) => seatById.get(id)).filter((s) => s && s.group === t.id)
        return { tierId: t.id, name: t.name, color: t.color, price: t.price, qty: chosen.length, seats: chosen }
      })
      .filter((l) => l.qty > 0)
    const qtyLines = standingTiers
      .filter((t) => qty[t.id] > 0)
      .map((t) => ({ tierId: t.id, name: t.name, color: t.color, price: t.price, qty: qty[t.id] }))
    return [...qtyLines, ...seatLines]
  }, [event.tiers, standingTiers, seats, seatById, qty]) // eslint-disable-line react-hooks/exhaustive-deps

  const count = lines.reduce((s, l) => s + l.qty, 0)
  const subtotal = lines.reduce((s, l) => s + l.qty * l.price, 0)
  /* ---------- Đồng bộ khi số vé còn lại thay đổi ---------- */
  useEffect(() => {
    setSeats((s) => (s.some((id) => unavailableSeats.has(id)) ? s.filter((id) => !unavailableSeats.has(id)) : s))
  }, [unavailableSeats])
  useEffect(() => {
    setQty((q) => {
      let changed = false
      const next = { ...q }
      for (const t of event.tiers) {
        if (next[t.id] > t.remaining) {
          next[t.id] = t.remaining
          changed = true
        }
      }
      return changed ? next : q
    })
  }, [event.tiers])

  /* ---------- Thao tác chọn vé ---------- */
  // Một đơn chỉ MỘT hạng (khu vực) — như Ticketbox: chọn hạng khác thì thay hẳn lựa chọn cũ
  const selectedTier = lines[0]?.tierId ?? null
  const switchNotice = (name) => toast(tr('Bạn chỉ có thể chọn vé trong 1 khu vực — đã đổi sang {{name}}', { name }))
  const setTierQty = (tier, n) => {
    if (n > 0 && selectedTier && selectedTier !== tier.id) {
      setSeats([])
      setQty({ [tier.id]: Math.min(n, tier.max) })
      return switchNotice(tier.name)
    }
    if (n > tier.max) return toast(tier.quotaFull ? tr('Bạn đã mua đủ vé hạng này') : tr('{{name}}: tối đa {{max}} vé', { name: tier.name, max: tier.max }))
    setQty((q) => ({ ...q, [tier.id]: Math.max(0, n) }))
  }

  const pickZone = (id) => setActiveZone(id)
  const [zoneDialog, setZoneDialog] = useState(null) // khu đứng vừa bấm trên sơ đồ → hộp thoại chọn số lượng
  const openZone = (id) => {
    pickZone(id)
    setZoneDialog(id)
  }

  /** Bấm một mức giá: sơ đồ khu → mở khu còn vé đầu tiên của mức đó; sơ đồ ghế → bật/tắt làm nổi bật */
  const pickGroup = (gid) => {
    setFocusGroup((cur) => (cur === gid ? null : gid))
    if ((layout === 'zones' || layout === 'mixed') && gid) {
      const first = standingTiers.find((t) => t.group === gid && t.remaining > 0)
      if (first) (vector ? pickZone : openZone)(first.id) // sơ đồ khu kiểu cũ: mở luôn hộp thoại chọn số lượng
    }
  }
  const highlight = hoverGroup ?? focusGroup
  const hasMap = layout === 'zones' || layout === 'seats' || layout === 'mixed'

  const toggleSeat = (id) => {
    if (seats.includes(id)) return setSeats((s) => s.filter((x) => x !== id))
    const tier = event.tiers.find((t) => t.id === seatById?.get(id)?.group)
    if (tier && tier.max === 0) return toast(tier.quotaFull ? tr('Bạn đã mua đủ vé hạng này') : tr('{{name}} đã hết lượt chọn', { name: tier.name }))
    if (tier && selectedTier && selectedTier !== tier.id) {
      setQty({})
      setSeats([id])
      return switchNotice(tier.name)
    }
    if (tier && count >= tier.max) return toast(tr('{{name}}: tối đa {{max}} vé', { name: tier.name, max: tier.max }))
    if (count >= maxPerOrder) return toast(tr('Mỗi đơn tối đa {{maxPerOrder}} vé', { maxPerOrder }))
    setSeats((s) => [...s, id])
  }

  /** Giữ chỗ thật 15 phút (POST /orders/hold) rồi sang bước Bảng câu hỏi — spec 2026-11-11-checkout-hold-questions */
  const startHold = async () => {
    if (holding) return
    setHolding(true)
    try {
      const hold = await holdOrder({
        slug: event.slug,
        showId: show.id,
        ...(seats.length ? { seats } : {}),
        ...(lines.some((l) => !l.seats) ? { items: lines.filter((l) => !l.seats).map((l) => ({ tierId: l.tierId, qty: l.qty })) } : {}),
      })
      rememberPick(hold.id, `${slugPath(event.slug)}/dat-ve?suat=${show.id}`) // hết giờ / chọn lại → quay về đúng suất này
      navigate(`/dat-ve/${hold.id}/cau-hoi`)
    } catch (err) {
      toast(err.message)
      if (err.status === 409) {
        refresh() // vé / ghế vừa bị người khác lấy → cập nhật sơ đồ để chọn lại
        onTurnLost() // hoặc hết lượt chọn vé: hỏi lại phòng chờ (còn lượt thì không đổi gì)
      }
    } finally {
      setHolding(false)
    }
  }

  const selectedSet = useMemo(() => new Set(seats), [seats])
  // Khu đứng đang chọn + số lượng (nếu có khu đứng) và ghế đã chọn (nếu có hạng bán theo ghế)
  const selectionPanels = (
    <>
      {standingTiers.length > 0 && layout !== 'list' && (
        <ZoneSelection tiers={standingTiers} qty={qty} onQty={setTierQty} active={activeZone} onActive={pickZone} />
      )}
      {hasSeats && <SeatSelection map={map} tiers={event.tiers} selected={seats} onToggle={toggleSeat} />}
    </>
  )

  /* ---------- Chọn vé ---------- */
  const dialogTier = zoneDialog ? event.tiers.find((t) => t.id === zoneDialog) : null
  const dialog = dialogTier && (
    <ZoneDialog
      tier={dialogTier}
      qty={qty}
      onQty={setTierQty}
      count={count}
      subtotal={subtotal}
      onClose={() => setZoneDialog(null)}
      onContinue={() => {
        setZoneDialog(null)
        startHold()
      }}
    />
  )

  /* ---------- Bước 1 có sơ đồ: toàn màn hình (sơ đồ trái, bảng giá + nút tiếp tục phải) ---------- */
  if (hasMap) {
    const onlySeats = layout === 'seats' || (vector && standingTiers.length === 0)
    const removeLine = (l) => {
      if (l.seats) {
        const ids = new Set(l.seats.map((x) => x.id))
        setSeats((s) => s.filter((id) => !ids.has(id)))
      } else setQty((q) => ({ ...q, [l.tierId]: 0 }))
    }
    return (
      <>
        {dialog}
        <FullscreenPicker
          event={event}
          show={show}
          backTo={slugPath(event.slug)}
          onBack={onBack}
          timer={timer}
          title={onlySeats ? tr('Chọn ghế') : tr('Chọn khu vực')}
          hint={onlySeats ? tr('Bấm vào khu để phóng tới, rồi bấm ghế để chọn') : tr('Bấm vào khu vực để chọn vé')}
          shows={event.shows}
          onShowChange={onShowChange}
          tiers={event.tiers}
          highlight={highlight}
          onHover={setHoverGroup}
          onPick={pickGroup}
          lines={lines}
          count={count}
          total={subtotal}
          buttonLabel={count === 0 ? (onlySeats ? tr('Vui lòng chọn ghế') : tr('Vui lòng chọn vé')) : tr('Tiếp tục · {{count}} vé', { count })}
          onContinue={startHold}
          onRemoveLine={removeLine}
          panels={vector || layout === 'zones' ? null : selectionPanels} // khu đứng: chọn số lượng trong hộp thoại
        >
          {vector ? (
            <VenueMap
              fill
              map={map}
              tiers={event.tiers}
              qty={qty}
              activeZone={activeZone}
              onZone={openZone}
              selected={selectedSet}
              unavailable={unavailableSeats}
              onToggleSeat={toggleSeat}
              highlight={highlight}
            />
          ) : (
            <div className="h-full overflow-auto px-4 pb-6 pt-20">
              {layout === 'zones' ? (
                <ZoneMapArea map={map} tiers={event.tiers} qty={qty} active={activeZone} onActive={openZone} loading={!loaded} highlight={highlight} />
              ) : (
                <SeatMapArea map={map} tiers={event.tiers} unavailable={unavailableSeats} selected={seats} onToggle={toggleSeat} loading={!loaded} highlight={highlight} />
              )}
            </div>
          )}
        </FullscreenPicker>
      </>
    )
  }

  return (
    <>
      {dialog}
      <div className="mb-6 max-w-xl">
        <Steps step={1} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start lg:gap-8">
        <div className="min-w-0">
          {(
            <>
              <ShowPicker shows={event.shows} value={show.id} onChange={onShowChange} />
              {hasMap && (
                <div className="animate-pop">
                  {/* Điện thoại / máy tính bảng: bảng giá dạng dải nhãn ngay trên sơ đồ */}
                  <PriceLegend variant="chips" tiers={event.tiers} highlight={focusGroup} onPick={pickGroup} className="mb-3 lg:hidden" />
                  {vector ? (
                    <div className="space-y-2">
                      <VenueMap map={map} tiers={event.tiers} qty={qty} activeZone={activeZone} onZone={(id) => {
                          pickZone(id)
                          setZoneDialog(id)
                        }} selected={selectedSet} unavailable={unavailableSeats} onToggleSeat={toggleSeat} highlight={highlight} />
                      <VenueLegend />
                    </div>
                  ) : layout === 'zones' ? (
                    <ZoneMapArea map={map} tiers={event.tiers} qty={qty} active={activeZone} onActive={pickZone} loading={!loaded} highlight={highlight} />
                  ) : (
                    <SeatMapArea map={map} tiers={event.tiers} unavailable={unavailableSeats} selected={seats} onToggle={toggleSeat} loading={!loaded} highlight={highlight} />
                  )}
                  <div className="mt-4 space-y-4 lg:hidden">{selectionPanels}</div>
                </div>
              )}
              {layout === 'list' && <ListPicker tiers={event.tiers} qty={qty} onQty={setTierQty} />}
            </>
          )}
        </div>

        {/* Cột phải: bám theo khi cuộn để luôn nhìn thấy cùng sơ đồ */}
        <div className="space-y-4 lg:sticky lg:top-36 lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto lg:pb-2 lg:pr-1">
          {hasMap && (
            <div className="hidden space-y-4 lg:block">
              {selectionPanels}
              <PriceLegend tiers={event.tiers} highlight={highlight} onHover={setHoverGroup} onPick={pickGroup} />
            </div>
          )}
        <Summary sticky={false} event={event} show={show} lines={lines} subtotal={subtotal} discount={0} total={subtotal} coupon={null}>
          <Button variant="accent" size="lg" className="w-full" disabled={count === 0 || holding} onClick={startHold}>
            {holding ? tr('Đang giữ chỗ…') : count === 0 ? (layout === 'seats' ? tr('Vui lòng chọn ghế') : tr('Vui lòng chọn vé')) : tr('Tiếp tục · {{count}} vé', { count })}
          </Button>
        </Summary>
        </div>
      </div>
    </>
  )
}

/** Trang đặt vé: /su-kien/:slug/dat-ve?suat=<mã suất> */
export default function BookingPage() {
  const { t: tr } = useTranslation()
  const { slug } = useParams()
  const [params, setParams] = useSearchParams()
  const { user, ready } = useAuth()
  const { event, loading, error, reload } = useEvent(slug)
  usePageTitle(event && `${tr('Chọn vé')}: ${event.title}`)
  const { map, loading: mapLoading, error: mapError } = useMap(event?.map)
  const [epoch, setEpoch] = useState(0) // tăng sau khi hủy đơn cũ: dựng lại Booking để tải lại tồn kho / ghế
  const navigate = useNavigate()
  const toast = useToast()
  const notOnSale = event?.status === 'coming' && Date.now() < event.saleOpensAt.getTime()
  const queue = useEventQueue(event?.slug, user && !notOnSale ? user.id : null) // phòng chờ: chưa tới lượt thì chưa hiện vé
  if (loading || mapLoading) return <Container className="py-20 text-center text-sm text-muted">{tr('Đang tải…')}</Container>
  if (error) return <LoadFailed title={tr('Chưa tải được sự kiện')} onRetry={reload} />
  if (!event) return <NotFoundPage />
  if (mapError) return <Container className="py-20 text-center text-sm text-muted">{tr('Không tải được sơ đồ:')} {mapError}</Container>
  if (!ready) return <Container className="py-20 text-center text-sm text-muted">{tr('Đang tải…')}</Container>

  // Suất trên URL đã bắt đầu (đóng bán) → chuyển sang suất còn mở đầu tiên
  const show =
    event.shows.find((s) => s.id === params.get('suat') && !s.closed) || event.shows.find((s) => !s.closed) || event.shows[0]
  const pickOver = async () => {
    const q = await queue.join() // không ai chờ → được thêm 5 phút, vé đang chọn giữ nguyên
    if (q?.state === 'waiting') toast(tr('Đã hết thời gian chọn vé'))
  }
  const picking = queue.status === 'active'
  const timer = picking && <PickTimer pickUntil={queue.queue.pickUntil} deadline={queue.queue.deadline} onDone={pickOver} />
  const onMap = ['zones', 'seats', 'mixed'].includes(event.layout) // sơ đồ toàn màn hình tự có nút trở về + đồng hồ

  return (
    <>
    <ActiveHoldGate slug={event.slug} enabled={!!user && !notOnSale} onReleased={() => {
      setEpoch((n) => n + 1)
      queue.join() // hủy đơn cũ là trả chỗ: xin lượt lại
    }} />
    <Container className="py-6 md:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link to={slugPath(event.slug)} onClick={picking ? queue.leave : undefined} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="size-4" /> {tr('Quay lại sự kiện')}
        </Link>
        <div className="flex items-center gap-3">
          {!onMap && timer}
          <span className="rounded-sm border border-line bg-surface px-2 py-0.5 text-[11px] font-semibold tracking-[0.1em] uppercase">{tr(LAYOUT_LABEL[event.layout]).toUpperCase()}</span>
        </div>
      </div>

      {!user ? (
        <LoginGate title={tr('Đăng nhập để đặt vé')} desc={tr('Vé điện tử sẽ được lưu vào tài khoản của bạn.')} />
      ) : notOnSale ? (
        <div className="mx-auto max-w-md rounded-sm border border-line bg-surface p-8 text-center">
          <Clock className="mx-auto size-10 text-accent" />
          <h1 className="mt-3 font-display text-2xl font-medium">{tr('Sự kiện chưa mở bán')}</h1>
          <p className="mt-2 text-sm text-muted">{tr('Quay lại trang sự kiện để bật nhắc nhở khi mở bán nhé.')}</p>
        </div>
      ) : queue.status === 'joining' ? (
        <p role="status" className="py-14 text-center text-sm text-muted">{queue.error || tr('Đang tải…')}</p>
      ) : !picking ? (
        <WaitingRoom event={event} show={show} status={queue.status} queue={queue.queue} error={queue.error} gone={queue.gone} onJoin={queue.join} onEnter={queue.enter}
          onLeave={() => {
            queue.leave()
            navigate(slugPath(event.slug))
          }} />
      ) : (
        <Booking key={`${user.id}|${show.id}|${epoch}`} event={event} map={map} show={show} timer={timer} onBack={queue.leave} onTurnLost={queue.join}
          onShowChange={(id) => setParams({ suat: id }, { replace: true })} />
      )}
    </Container>
    </>
  )
}
