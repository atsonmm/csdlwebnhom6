import { useMemo, useState } from 'react'
import { MousePointerClick, X } from 'lucide-react'
import { priceGroups } from '@/utils/eventFormat'
import { formatK, formatVND, seatCode } from '@/utils/format'
import { cn } from '@/utils/utils'
import { Stepper } from './BookingParts'
import MapCanvas from './MapCanvas'
import SeatMap, { SEAT_COLORS } from './SeatMap'
import ZoneMap from './ZoneMap'
import { useTranslation } from 'react-i18next'
import { tx } from '@/i18n'

const stockText = (n) => (n === 0 ? tx('Hết vé') : n < 20 ? tx('Còn {{n}}', { n }) : tx('Còn vé'))
const SOLD_COLOR = '#4b5a50'

/* ==================== Bảng giá ====================
   variant="side"  : cột bên phải sơ đồ (màn hình rộng)
   variant="chips" : dải nhãn cuộn ngang phía trên sơ đồ (điện thoại)
   Rê chuột / chạm vào một mức giá → sơ đồ làm nổi bật các khu/ghế thuộc mức đó */
export function PriceLegend({ tiers, variant = 'side', highlight, onHover, onPick, className }) {
  const { t: tr } = useTranslation()
  const groups = priceGroups(tiers)

  if (variant === 'chips') {
    return (
      <div className={cn('-mx-4 overflow-x-auto px-4 pb-1 no-scrollbar sm:mx-0 sm:px-0', className)}>
        <ul className="flex w-max gap-2">
          {groups.map((g) => {
            const active = highlight === g.id
            return (
              <li key={g.id}>
                <button
                  type="button"
                  disabled={g.remaining === 0}
                  aria-pressed={active}
                  onClick={() => onPick?.(active ? null : g.id)}
                  className={cn(
                    'flex items-center gap-2 rounded-sm border px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-40',
                    active ? 'border-line bg-ink text-bg' : 'border-line bg-surface',
                  )}
                >
                  <span className="h-3 w-4 rounded-sm border border-line" style={{ background: g.remaining ? g.color : SOLD_COLOR }} />
                  {g.label}
                  <span className={active ? 'text-bg' : 'text-ok'}>{formatK(g.price / 1000)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    )
  }

  return (
    <section className={cn('rounded-sm border border-line bg-surface', className)} onMouseLeave={() => onHover?.(null)}>
      <div className="flex items-baseline justify-between border-b-2 border-line px-4 py-3">
        <h3 className="font-display text-lg font-medium">{tr('Giá vé')}</h3>
        <span className="text-xs text-muted">{tr('Rê chuột để xem vị trí')}</span>
      </div>
      <ul className="p-2">
        {groups.map((g) => {
          const active = highlight === g.id
          return (
            <li key={g.id}>
              <button
                type="button"
                disabled={g.remaining === 0}
                onMouseEnter={() => onHover?.(g.id)}
                onFocus={() => onHover?.(g.id)}
                onBlur={() => onHover?.(null)}
                onClick={() => onPick?.(g.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-sm px-2 py-2 text-left text-sm transition-colors disabled:cursor-default',
                  active ? 'bg-ink text-bg' : 'enabled:hover:bg-bg',
                )}
              >
                <span className="h-4 w-7 shrink-0 rounded border border-line" style={{ background: g.remaining ? g.color : SOLD_COLOR }} />
                <span className="min-w-0 flex-1">
                  <span className={cn('block font-bold leading-tight', g.remaining === 0 && 'line-through opacity-40')}>{g.label}</span>
                  <span className={cn('block text-xs', active ? 'text-bg/70' : 'text-muted')}>
                    {g.zones.length > 1 ? `${g.zones.length} khu · ` : ''}
                    {stockText(g.remaining)}
                  </span>
                </span>
                <span className={cn('tabular-nums text-xs font-semibold', g.remaining === 0 ? 'opacity-40' : active ? 'text-bg' : 'text-ok')}>{formatVND(g.price)}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/* ==================== 1. Chỉ chọn loại vé ==================== */
export function ListPicker({ tiers, qty, onQty }) {
  const { t: tr } = useTranslation()
  return (
    <section className="animate-pop overflow-hidden rounded-sm border border-line bg-surface">
      <div className="border-b border-line px-5 py-3">
        <h2 className="font-display text-2xl font-medium">{tr('Chọn loại vé')}</h2>
      </div>
      <ul>
        {tiers.map((t) => {
          const soldOut = t.remaining === 0
          const n = qty[t.id] || 0
          return (
            <li key={t.id} className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-4 last:border-b-0', n > 0 && 'bg-accent/10')}>
              <div className="min-w-0 flex-1 max-sm:basis-full">
                <p className={cn('font-bold', soldOut && 'text-ink/40')}>{t.name}</p>
                <p className="mt-0.5 text-xs text-muted">{t.perks}</p>
                <p className="mt-1 tabular-nums text-[11px] font-semibold text-muted">
                  {soldOut ? tr('HẾT VÉ') : t.remaining < 20 ? <span className="text-danger">{tr('CHỈ CÒN')} {t.remaining} {tr('VÉ')}</span> : tr('TỐI ĐA {{v0}} VÉ/TÀI KHOẢN', { v0: t.cap ?? t.max })}
                  {t.held > 0 && !t.quotaFull && tr(' · ĐÃ CÓ {{held}} VÉ', { held: t.held })}
                </p>
                {t.quotaFull && <p className="mt-0.5 text-xs font-semibold text-danger">{tr('Bạn đã mua đủ vé hạng này')}</p>}
              </div>
              <p className={cn('text-lg font-semibold max-sm:mr-auto', soldOut ? 'text-ink/40 line-through' : 'text-ok')}>{formatVND(t.price)}</p>
              <Stepper label={t.name} value={n} max={Math.min(t.max, t.remaining)} disabled={soldOut} onChange={(v) => onQty(t, v)} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/* ==================== 2. Sơ đồ khu vực ==================== */
export function ZoneMapArea({ map, tiers, qty, active, onActive, loading, highlight }) {
  const { t: tr } = useTranslation()
  if (map.imageUrl) {
    // Sơ đồ là ẢNH do Ban tổ chức tải lên — chỉ để xem; chọn khu trong danh sách bên dưới
    return (
      <div className="space-y-3">
        <MapImage map={map} subtitle={tr('Xem sơ đồ, rồi chọn khu trong danh sách bên dưới')} loading={loading} />
        <ZoneList tiers={tiers} qty={qty} active={active} onActive={onActive} />
      </div>
    )
  }
  return (
    <MapCanvas title={tr('Chọn khu vực')} subtitle={tr('Bấm vào khu vực trên sơ đồ để chọn vé')} minWidth={560} loading={loading}>
      <ZoneMap map={map} tiers={tiers} active={active} picked={qty} onPick={onActive} highlight={highlight} />
    </MapCanvas>
  )
}

/** Ảnh sơ đồ do Ban tổ chức tải lên (chỉ để xem, phóng to được bằng nút của MapCanvas) */
function MapImage({ map, subtitle, loading }) {
  const { t: tr } = useTranslation()
  return (
    <MapCanvas title={map.name} subtitle={subtitle} minWidth={0} loading={loading}>
      <img src={map.imageUrl} alt={tr('Sơ đồ {{name}}', { name: map.name })} className="block h-auto w-full bg-surface" draggable={false} />
    </MapCanvas>
  )
}

/** Danh sách khu đứng cạnh ảnh sơ đồ */
function ZoneList({ tiers, qty, active, onActive }) {
  const { t: tr } = useTranslation()
  return (
    <ul aria-label={tr('Danh sách khu')} className="grid gap-2 sm:grid-cols-2">
      {tiers.map((t) => {
        const soldOut = t.remaining === 0
        return (
          <li key={t.id}>
            <button
              type="button"
              aria-label={tr('Chọn {{name}}', { name: t.name })}
              aria-pressed={active === t.id}
              disabled={soldOut}
              onClick={() => onActive(t.id)}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-sm border px-3 py-2 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-45',
                active === t.id ? 'border-accent bg-accent/10' : 'border-line bg-surface hover:border-ink',
              )}
            >
              <span className="size-3 shrink-0 rounded-full border border-line" style={{ background: t.color }} />
              <span className="min-w-0 flex-1">
                <b className="block truncate">{t.name}</b>
                <span className="text-xs text-muted">{soldOut ? tr('Hết vé') : tr('{{v0}} · còn {{remaining}}', { v0: formatVND(t.price), remaining: t.remaining })}</span>
              </span>
              {qty[t.id] > 0 && <span className="tabular-nums text-xs font-semibold text-ok">✓ {qty[t.id]}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Khu đang chọn + số lượng + các khu đã chọn */
export function ZoneSelection({ tiers, qty, onQty, active, onActive, className }) {
  const { t: tr } = useTranslation()
  const tier = tiers.find((t) => t.id === active)
  const picked = tiers.filter((t) => qty[t.id] > 0)

  return (
    <section className={cn('rounded-sm border border-line bg-surface p-4', className)}>
      <p className="text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{tr('KHU ĐANG CHỌN')}</p>
      {tier ? (
        <div className="mt-1.5 animate-pop">
          <div className="flex items-start gap-3">
            <span className="mt-1 h-8 w-2.5 shrink-0 rounded-full border border-line" style={{ background: tier.color }} />
            <div className="min-w-0 flex-1">
              <p className="font-display text-xl font-medium leading-tight">{tier.name}</p>
              <p className="text-lg text-ok font-semibold">{formatVND(tier.price)}</p>
            </div>
          </div>
          <p className="mt-1.5 text-xs text-muted">{tier.perks}</p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold">
              {stockText(tier.remaining)} · {tier.quotaFull ? tr('Bạn đã mua đủ vé hạng này') : tr('còn chọn được {{max}} vé', { max: tier.max })}
            </span>
            <Stepper label={tier.name} value={qty[tier.id] || 0} max={Math.min(tier.max, tier.remaining)} disabled={tier.remaining === 0} onChange={(v) => onQty(tier, v)} />
          </div>
        </div>
      ) : (
        <p className="mt-1.5 flex items-center gap-2 text-sm text-muted">
          <MousePointerClick className="size-5 shrink-0" /> {tr('Bấm vào một khu trên sơ đồ hoặc trong bảng giá.')}
        </p>
      )}

      {picked.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2 border-t-2 border-dashed border-line pt-3">
          {picked.map((t) => (
            <span key={t.id} className="flex items-center gap-1.5 rounded-sm border border-line bg-bg py-1 pl-2 pr-1 text-xs font-semibold">
              <span className="size-2.5 rounded-full border border-line" style={{ background: t.color }} />
              <button type="button" onClick={() => onActive(t.id)} className="hover:underline">
                {t.name} × {qty[t.id]}
              </button>
              <button type="button" aria-label={tr('Bỏ {{name}}', { name: t.name })} onClick={() => onQty(t, 0)} className="grid size-5 place-items-center rounded hover:bg-danger hover:text-white">
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </section>
  )
}

/* ==================== 3. Sơ đồ ghế ==================== */
export function SeatMapArea({ map: seatMap, tiers, unavailable, selected, onToggle, loading, highlight }) {
  const { t: tr } = useTranslation()
  const selectedSet = useMemo(() => new Set(selected), [selected])
  if (seatMap.imageUrl) return <ImageSeatArea map={seatMap} tiers={tiers} unavailable={unavailable} selected={selectedSet} onToggle={onToggle} loading={loading} />

  const dot = (color, label) => (
    <span className="flex items-center gap-1.5">
      <span className="size-3 rounded-full border border-bg/40" style={{ background: color }} />
      {label}
    </span>
  )

  return (
    <MapCanvas
      title={tr('Chọn ghế')}
      subtitle={tr('Bấm vào ghế để chọn, bấm lần nữa để bỏ chọn')}
      minWidth={seatMap.width > 700 ? 720 : 460}
      loading={loading}
      legend={
        <>
          {dot('#f0ece2', tr('Còn trống (màu theo hạng)'))}
          {dot(SEAT_COLORS.selected, tr('Đang chọn'))}
          {dot(SEAT_COLORS.unavailable, tr('Đã bán'))}
        </>
      }
    >
      <SeatMap seatMap={seatMap} tiers={tiers} unavailable={unavailable} selected={selectedSet} onToggle={onToggle} highlight={highlight} />
    </MapCanvas>
  )
}

/** Danh sách ghế đã chọn */
export function SeatSelection({ map, tiers, selected, onToggle, className }) {
  const { t: tr } = useTranslation()
  const seatById = useMemo(() => new Map(map.seats.map((s) => [s.id, s])), [map])
  return (
    <section className={cn('rounded-sm border border-line bg-surface p-4', className)}>
      <p className="text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{tr('GHẾ ĐÃ CHỌN (')}{selected.length})</p>
      {selected.length ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {selected.map((id) => {
            const s = seatById.get(id)
            const t = tiers.find((x) => x.id === s.group)
            return (
              <span key={id} title={`${s.label} · ${t ? formatVND(t.price) : ''}`} className="flex animate-pop items-center gap-1.5 rounded-sm border border-line bg-bg py-1 pl-2 pr-1 text-xs font-semibold">
                <span className="size-2.5 rounded-full border border-line" style={{ background: t?.color }} />
                {seatCode(s)}
                <span className="font-normal text-muted">· {t?.name}{t ? ` · ${formatVND(t.price)}` : ''}</span>
                <button type="button" aria-label={tr('Bỏ ghế {{label}}', { label: s.label })} onClick={() => onToggle(id)} className="grid size-5 place-items-center rounded hover:bg-danger hover:text-white">
                  <X className="size-3" />
                </button>
              </span>
            )
          })}
        </div>
      ) : (
        <p className="mt-1.5 flex items-center gap-2 text-sm text-muted">
          <MousePointerClick className="size-5 shrink-0" /> {tr('Chưa chọn ghế nào, bấm vào ghế trên sơ đồ.')}
        </p>
      )}
    </section>
  )
}

/* ==================== 4. Sơ đồ CHỖ NGỒI bằng ảnh: chọn khu → lưới ghế của khu ==================== */
function ImageSeatArea({ map, tiers, unavailable, selected, onToggle, loading }) {
  const { t: tr } = useTranslation()
  const zones = map.zones || []
  const [zoneId, setZoneId] = useState(null)
  const bySection = useMemo(() => {
    const out = {}
    for (const st of map.seats) (out[st.section] ||= []).push(st)
    return out
  }, [map])
  const zone = zones.find((z) => z.id === zoneId)
  const tierOf = (gid) => tiers.find((t) => t.id === gid)

  return (
    <div className="space-y-3">
      <MapImage map={map} subtitle={tr('Xem sơ đồ, chọn khu bên dưới rồi chọn ghế')} loading={loading} />
      <ul aria-label={tr('Danh sách khu ghế')} className="grid gap-2 sm:grid-cols-2">
        {zones.map((z) => {
          const seats = bySection[z.id] || []
          const free = seats.filter((st) => !unavailable.has(st.id)).length
          const picked = seats.filter((st) => selected.has(st.id)).length
          const t = tierOf(z.group)
          return (
            <li key={z.id}>
              <button
                type="button"
                aria-label={tr('Chọn {{label}}', { label: z.label })}
                aria-pressed={zoneId === z.id}
                disabled={free === 0}
                onClick={() => setZoneId(z.id)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-sm border px-3 py-2 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-45',
                  zoneId === z.id ? 'border-accent bg-accent/10' : 'border-line bg-surface hover:border-ink',
                )}
              >
                <span className="size-3 shrink-0 rounded-full border border-line" style={{ background: t?.color }} />
                <span className="min-w-0 flex-1">
                  <b className="block truncate">{z.label}</b>
                  <span className="text-xs text-muted">{free === 0 ? tr('Hết ghế') : tr('{{v0}} · còn {{free}}/{{length}} ghế', { v0: t ? formatVND(t.price) : '', free, length: seats.length })}</span>
                </span>
                {picked > 0 && <span className="tabular-nums text-xs font-semibold text-ok">✓ {picked}</span>}
              </button>
            </li>
          )
        })}
      </ul>
      {zone ? (
        <SeatGrid zone={zone} seats={bySection[zone.id] || []} unavailable={unavailable} selected={selected} onToggle={onToggle} />
      ) : (
        <p className="flex items-center gap-2 rounded-sm border border-dashed border-line px-3 py-3 text-sm text-muted">
          <MousePointerClick className="size-5 shrink-0" /> {tr('Chọn một khu để xem và chọn ghế.')}
        </p>
      )}
    </div>
  )
}

/** Lưới ghế của một khu: hàng A… × ghế 1…n; trống · đang chọn · đã bán */
function SeatGrid({ zone, seats, unavailable, selected, onToggle }) {
  const { t: tr } = useTranslation()
  const rows = useMemo(() => {
    const out = new Map()
    for (const st of seats) {
      if (!out.has(st.row)) out.set(st.row, [])
      out.get(st.row).push(st)
    }
    return [...out.entries()].map(([row, list]) => [row, [...list].sort((a, b) => a.num - b.num)])
  }, [seats])
  return (
    <section className="rounded-sm border border-line bg-dark p-4 text-bg">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-lg text-bg font-semibold">{zone.label}</p>
        <p className="flex flex-wrap gap-3 text-xs">
          <span className="flex items-center gap-1"><span className="size-3 rounded-sm border border-bg/60 bg-surface" /> {tr('Trống')}</span>
          <span className="flex items-center gap-1"><span className="size-3 rounded-sm" style={{ background: SEAT_COLORS.selected }} /> {tr('Đang chọn')}</span>
          <span className="flex items-center gap-1"><span className="size-3 rounded-sm" style={{ background: SEAT_COLORS.unavailable }} /> {tr('Đã bán')}</span>
        </p>
      </div>
      <p className="mb-2 rounded-sm bg-bg/10 py-1 text-center text-[11px] font-semibold tracking-[0.1em] uppercase">{tr('SÂN KHẤU')}</p>
      <div role="group" aria-label={tr('Ghế của {{label}}', { label: zone.label })} className="overflow-x-auto pb-1">
        <div className="mx-auto w-max space-y-1.5">
          {rows.map(([row, list]) => (
            <div key={row} className="flex items-center gap-1.5">
              <span className="w-5 text-center tabular-nums text-xs font-semibold text-bg/60">{row}</span>
              {list.map((st) => {
                const sold = unavailable.has(st.id)
                const on = selected.has(st.id)
                return (
                  <button
                    key={st.id}
                    type="button"
                    aria-label={st.label}
                    aria-pressed={on}
                    disabled={sold}
                    onClick={() => onToggle(st.id)}
                    className={cn(
                      'grid size-7 place-items-center rounded-sm border text-[11px] font-bold transition',
                      sold ? 'cursor-not-allowed border-transparent text-bg/40' : on ? 'border-bg text-ink' : 'border-line bg-surface text-ink hover:brightness-110',
                    )}
                    style={sold ? { background: SEAT_COLORS.unavailable } : on ? { background: SEAT_COLORS.selected } : undefined}
                  >
                    {sold ? '✕' : st.num}
                  </button>
                )
              })}
              <span className="w-5 text-center tabular-nums text-xs font-semibold text-bg/60">{row}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
