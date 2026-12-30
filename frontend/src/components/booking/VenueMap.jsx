import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Minus, Move, Plus, RotateCcw, ScanSearch } from 'lucide-react'
import { formatVND, seatCode } from '@/utils/format'
import { bbox, parsePoints } from '@/utils/venueGeometry'
import { cn } from '@/utils/utils'
import { useTranslation } from 'react-i18next'

export const VENUE_COLORS = { sold: '#4b5a50', selected: '#2fd27a', stage: '#c9cdbf', block: '#2a3a31', bg: '#17201b' }
const NOOP_SET = new Set()
const MAX_ZOOM = 8 // phóng tối đa 8 lần
const DRAG_PX = 5 // kéo quá 5px mới tính là di chuyển (dưới mức đó là bấm)
const zoomBtn =
  'grid size-10 place-items-center rounded-full border border-bg/40 bg-dark/90 text-bg transition hover:bg-bg hover:text-ink disabled:pointer-events-none disabled:opacity-30'

/** viewBox "x y w h" → mảng số */
const vb = (s) => s.split(/\s+/).map(Number)

/** Cỡ khung (px) khi fill — theo dõi bằng ResizeObserver; không fill → null */
function useFrameSize(ref, on) {
  const [size, setSize] = useState(null)
  useEffect(() => {
    const el = ref.current
    if (!on || !el || typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      if (width > 0 && height > 0) setSize((s) => (s && s[0] === Math.round(width) && s[1] === Math.round(height) ? s : [Math.round(width), Math.round(height)]))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref, on])
  return on ? size : null
}

/** Nới viewBox của sơ đồ cho cùng tỉ lệ với khung (sơ đồ nằm giữa, chừa lề 4%) — để kéo / phóng tính đúng toạ độ */
function fitBox(b, size) {
  if (!size) return b
  const pad = 0.04
  let w = b[2] * (1 + pad * 2)
  let h = b[3] * (1 + pad * 2)
  const ca = size[0] / size[1]
  if (w / h < ca) w = h * ca
  else h = w / ca
  return [b[0] + b[2] / 2 - w / 2, b[1] + b[3] / 2 - h / 2, w, h]
}

/** viewBox đang hiển thị: animate = chuyển mượt (nút bấm, chọn khu); không animate = theo tay ngay (kéo, lăn chuột) */
function useViewBox(view) {
  const [box, setBox] = useState(view.box)
  const cur = useRef(view.box)
  useEffect(() => {
    if (!view.animate) {
      cur.current = view.box
      setBox(view.box)
      return undefined
    }
    const from = cur.current
    const t0 = performance.now()
    let raf
    const step = () => {
      const k = Math.min(1, Math.max(0, (performance.now() - t0) / 260)) // cùng một đồng hồ với t0
      const e = 1 - (1 - k) ** 3
      const next = from.map((v, i) => v + (view.box[i] - v) * e)
      cur.current = next
      setBox(next)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [view])
  return [box, cur]
}

function fontFor(label, b, max = 22, charWidth = 0.6) {
  const w = b.x1 - b.x0
  const h = b.y1 - b.y0
  return Math.max(8, Math.min(max, (w * 0.9) / Math.max(3, label.length * charWidth), h * 0.45))
}

/**
 * Sơ đồ VECTOR (GET /api/maps/{id} có format "vector") — dùng cho khách mua vé và cho BTC xem trước.
 * Thao tác như bản đồ: kéo chuột / vuốt 1 ngón để di chuyển; lăn chuột / chụm 2 ngón / nút ＋ － để phóng to thu nhỏ.
 * - Khu ĐỨNG: bấm → onZone(mã khu) (mã khu = mã hạng vé); hết vé → xám, không bấm được.
 * - Khu NGỒI: bấm → phóng tới khu đó; khi đã phóng đủ gần bấm thẳng từng ghế → onToggleSeat(mã ghế).
 * tiers: hạng vé (remaining của suất đang chọn, seated); highlight: mã nhóm giá đang xem ở bảng giá.
 * fill: lấp kín khung cha (trang chọn vé toàn màn hình) — khung nhìn nới theo tỉ lệ khung, sơ đồ nằm giữa.
 */
function VenueMap({ map, tiers = [], qty = {}, activeZone, onZone, selected = NOOP_SET, unavailable = NOOP_SET, onToggleSeat, highlight, readOnly = false, fill = false, className }) {
  const { t: tr } = useTranslation()
  const base = useMemo(() => vb(map.viewBox), [map.viewBox])
  const frame = useRef(null)
  const size = useFrameSize(frame, fill)
  const full = useMemo(() => fitBox(base, size), [base, size])
  const [focus, setFocusRaw] = useState(null)
  const [info, setInfo] = useState(null) // ghế vừa bấm → hiện mã ghế + giá ở thanh trên sơ đồ
  const [view, setView] = useState(() => ({ box: full, animate: false }))
  const [box, cur] = useViewBox(view)
  const svg = useRef(null)
  const gesture = useRef({ pointers: new Map(), start: null, moved: false })
  const [dragging, setDragging] = useState(false)

  const tierById = useMemo(() => Object.fromEntries(tiers.map((t) => [t.id, t])), [tiers])
  const zones = useMemo(
    () =>
      (map.zones || []).map((z) => {
        const pts = parsePoints(z.shape.points)
        return { ...z, pts, box: bbox(pts) }
      }),
    [map.zones],
  )
  const seatsBySection = useMemo(() => {
    const out = {}
    for (const s of map.seats || []) (out[s.section] ||= []).push(s)
    return out
  }, [map.seats])
  const focused = zones.find((z) => z.id === focus)
  // đổi sơ đồ → về toàn cảnh; chỉ đổi cỡ khung (fill) → giữ tâm và mức phóng đang xem
  const last = useRef({ viewBox: map.viewBox, full })
  useEffect(() => {
    const prev = last.current
    last.current = { viewBox: map.viewBox, full }
    if (prev.full === full) return
    if (prev.viewBox !== map.viewBox) return setView({ box: full, animate: false })
    const [x, y, w, h] = cur.current
    const nw = full[2] / (prev.full[2] / w)
    const nh = nw / (full[2] / full[3])
    setView({ box: [x + w / 2 - nw / 2, y + h / 2 - nh / 2, nw, nh], animate: false })
  }, [full, map.viewBox]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- khung nhìn ---------- */
  const aspect = full[2] / full[3]
  const clamp = useCallback(
    ([x, y, w]) => {
      const nw = Math.min(full[2], Math.max(full[2] / MAX_ZOOM, w))
      const nh = nw / aspect
      // giữ tâm khung nhìn trong phạm vi sơ đồ
      const cx = Math.min(full[0] + full[2], Math.max(full[0], x + w / 2))
      const cy = Math.min(full[1] + full[3], Math.max(full[1], y + w / aspect / 2))
      return [cx - nw / 2, cy - nh / 2, nw, nh]
    },
    [full, aspect],
  )
  const go = (b, animate = true) => setView({ box: clamp(b), animate })
  const zoomAt = (factor, px, py, animate) => {
    const [x, y, w] = cur.current
    const nw = Math.min(full[2], Math.max(full[2] / MAX_ZOOM, w * factor))
    const k = nw / w
    go([px - (px - x) * k, py - (py - y) * k, nw], animate)
  }
  const zoomCenter = (factor) => {
    const [x, y, w, h] = cur.current
    zoomAt(factor, x + w / 2, y + h / 2, true)
  }
  const fitZone = (z) => {
    const pad = 40
    const { x0, y0, x1, y1 } = z.box
    let w = x1 - x0 + pad * 2
    const h = y1 - y0 + pad * 2
    if (w / h < aspect) w = h * aspect
    go([(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - w / aspect / 2, w])
  }
  const focusZone = (z) => {
    setFocusRaw(z?.id ?? null)
    setInfo(null)
    if (z) fitZone(z)
  }
  const resetView = () => {
    setFocusRaw(null)
    setInfo(null)
    go(full)
  }
  const zoomed = box[2] <= full[2] * 0.55 // đủ gần → bấm thẳng được ghế của mọi khu
  const scale = full[2] / box[2]

  /** toạ độ màn hình → toạ độ sơ đồ */
  const toMap = (clientX, clientY, b = cur.current) => {
    const r = svg.current.getBoundingClientRect()
    return [b[0] + ((clientX - r.left) / (r.width || 1)) * b[2], b[1] + ((clientY - r.top) / (r.height || 1)) * b[3]]
  }

  /* ---------- lăn chuột: phóng quanh con trỏ ---------- */
  useEffect(() => {
    const el = svg.current
    if (!el) return undefined
    const onWheel = (e) => {
      e.preventDefault()
      const [px, py] = toMap(e.clientX, e.clientY)
      zoomAt(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004), px, py, false)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- kéo / vuốt / chụm 2 ngón ---------- */
  const snapshot = () => {
    const g = gesture.current
    const pts = [...g.pointers.values()]
    g.start = { box: cur.current, pts }
  }
  const onPointerDown = (e) => {
    const g = gesture.current
    if (g.pointers.size === 0) g.moved = false
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    snapshot()
  }
  const onPointerMove = (e) => {
    const g = gesture.current
    if (!g.pointers.has(e.pointerId)) return
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pts = [...g.pointers.values()]
    const st = g.start
    if (!st) return
    if (pts.length === 1 && st.pts.length === 1) {
      const dx = pts[0].x - st.pts[0].x
      const dy = pts[0].y - st.pts[0].y
      if (!g.moved && Math.hypot(dx, dy) < DRAG_PX) return
      if (!g.moved) {
        g.moved = true
        setDragging(true)
        svg.current.setPointerCapture?.(e.pointerId)
      }
      const r = svg.current.getBoundingClientRect()
      const k = st.box[2] / (r.width || 1)
      go([st.box[0] - dx * k, st.box[1] - dy * k, st.box[2]], false)
    } else if (pts.length >= 2 && st.pts.length >= 2) {
      g.moved = true
      const d0 = Math.hypot(st.pts[0].x - st.pts[1].x, st.pts[0].y - st.pts[1].y) || 1
      const d1 = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1
      const [mx, my] = toMap((st.pts[0].x + st.pts[1].x) / 2, (st.pts[0].y + st.pts[1].y) / 2, st.box)
      const nw = Math.min(full[2], Math.max(full[2] / MAX_ZOOM, st.box[2] * (d0 / d1)))
      const k = nw / st.box[2]
      // giữ điểm giữa 2 ngón đứng yên dưới tay, đồng thời di chuyển theo tay
      const r = svg.current.getBoundingClientRect()
      const panX = (((pts[0].x + pts[1].x) / 2 - (st.pts[0].x + st.pts[1].x) / 2) * nw) / (r.width || 1)
      const panY = (((pts[0].y + pts[1].y) / 2 - (st.pts[0].y + st.pts[1].y) / 2) * nw) / (r.width || 1)
      go([mx - (mx - st.box[0]) * k - panX, my - (my - st.box[1]) * k - panY, nw], false)
    }
  }
  const onPointerUp = (e) => {
    const g = gesture.current
    g.pointers.delete(e.pointerId)
    if (svg.current?.hasPointerCapture?.(e.pointerId)) svg.current.releasePointerCapture(e.pointerId)
    snapshot()
    if (g.pointers.size === 0) setDragging(false)
  }
  /** vừa kéo xong thì cú "click" sinh ra sau đó không tính là bấm */
  const wasDrag = () => gesture.current.moved

  /* ---------- trạng thái khu ---------- */
  const freeSeats = (z) => (seatsBySection[z.id] || []).filter((s) => !unavailable.has(s.id)).length
  const zoneState = (z) => {
    if (z.kind === 'seated') {
      const t = tierById[z.group]
      const free = freeSeats(z)
      return { t, soldOut: free === 0 || (t && t.remaining === 0), free }
    }
    const t = tierById[z.id]
    return { t, soldOut: !readOnly && (!t || t.remaining === 0), free: t?.remaining ?? z.cap }
  }
  const clickZone = (z) => {
    const { soldOut } = zoneState(z)
    if (z.kind === 'seated') return focusZone(z.id === focus ? null : z)
    if (!soldOut && !readOnly) onZone?.(z.id)
  }

  const groups = map.groups || {}
  const infoSeat = info && (map.seats || []).find((x) => x.id === info)
  const headerZone = focused || (infoSeat && zones.find((z) => z.id === infoSeat.section))

  return (
    <div ref={frame} className={cn('relative overflow-hidden bg-ink text-bg', fill ? 'h-full w-full' : 'rounded-sm border border-line', className)}>
      {headerZone && (
        <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 bg-ink/85 px-3 py-2 text-sm backdrop-blur">
          <span className="min-w-0 truncate font-bold text-bg">
            {headerZone.label}
            <span className="ml-2 font-normal text-bg/70">
              {readOnly ? tr('{{length}} ghế', { length: (seatsBySection[headerZone.id] || []).length }) : tr('còn {{v0}} ghế · bấm ghế để chọn', { v0: freeSeats(headerZone) })}
            </span>
          </span>
          {infoSeat &&
            (() => {
              const t = tierById[infoSeat.group]
              const sold = unavailable.has(infoSeat.id)
              const state = sold ? tr('Đã bán') : selected.has(infoSeat.id) ? tr('Đã chọn') : tr('Đã bỏ chọn')
              return (
                <span role="status" className="absolute inset-x-0 top-full flex flex-wrap items-center gap-x-2 bg-bg px-3 py-1.5 text-xs font-bold text-ink">
                  <span>
                    {tr('Ghế')} {seatCode(infoSeat)}
                    {infoSeat.type === 'accessible' ? tr(' · Ghế xe lăn') : ''}
                  </span>
                  {t && <span className="tabular-nums">{formatVND(t.price)}</span>}
                  <span className={sold ? 'text-danger' : ''}>· {state}</span>
                </span>
              )
            })()}
          <button type="button" onClick={resetView} className="flex shrink-0 items-center gap-1 rounded-full border border-bg/40 px-3 py-1 text-xs font-bold text-bg hover:bg-bg hover:text-ink">
            <ScanSearch className="size-3.5" /> {tr('Toàn bộ sơ đồ')}
          </button>
        </div>
      )}

      <div className="absolute bottom-3 right-3 z-10 flex flex-col items-center gap-2">
        <button type="button" aria-label={tr('Phóng to sơ đồ')} title={tr('Phóng to')} className={zoomBtn} disabled={scale >= MAX_ZOOM - 0.01} onClick={() => zoomCenter(1 / 1.5)}>
          <Plus className="size-5" />
        </button>
        <button type="button" aria-label={tr('Về lại ban đầu')} title={tr('Về lại ban đầu')} className={zoomBtn} disabled={scale <= 1.01 && !focus && box[0] === full[0] && box[1] === full[1]} onClick={resetView}>
          <RotateCcw className="size-4" />
        </button>
        <button type="button" aria-label={tr('Thu nhỏ sơ đồ')} title={tr('Thu nhỏ')} className={zoomBtn} disabled={scale <= 1.01} onClick={() => zoomCenter(1.5)}>
          <Minus className="size-5" />
        </button>
        <span className="rounded-full bg-ink/80 px-2 py-0.5 tabular-nums text-[11px] font-semibold text-bg">{Math.round(scale * 100)}%</span>
      </div>
      {!readOnly && (
        <p className="pointer-events-none absolute bottom-3 left-3 z-10 hidden items-center gap-1.5 rounded-full bg-ink/80 px-3 py-1 text-xs text-bg/80 sm:flex">
          <Move className="size-3.5" /> {tr('Kéo để di chuyển · lăn chuột để phóng to')}
        </p>
      )}

      <svg
        ref={svg}
        viewBox={box.join(' ')}
        className={cn('block w-full select-none', fill ? 'h-full' : 'h-auto', dragging ? 'cursor-grabbing' : 'cursor-grab')}
        role="group"
        aria-label={tr('Sơ đồ {{name}}', { name: map.name })}
        style={fill ? { touchAction: 'none' } : { aspectRatio: `${full[2]} / ${full[3]}`, touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <rect x={full[0] - 4000} y={full[1] - 4000} width={full[2] + 8000} height={full[3] + 8000} fill={VENUE_COLORS.bg} onClick={() => !wasDrag() && focus && resetView()} />
        {map.background && (
          <image href={map.background.url} x={full[0]} y={full[1]} width={full[2]} height={full[3]} preserveAspectRatio="xMidYMid meet" opacity={map.background.opacity} pointerEvents="none" />
        )}
        {(map.decor || []).map((d, i) => {
          if (d.kind === 'label')
            return (
              <text key={i} x={d.lx} y={d.ly} fontSize={d.fs} textAnchor="middle" dominantBaseline="central" fill="#9aa59b" fontWeight="700" fontFamily="ui-monospace, monospace" pointerEvents="none">
                {d.text?.[0]}
              </text>
            )
          const pts = parsePoints(d.shape.points)
          return (
            <g key={i} pointerEvents="none">
              <polygon points={d.shape.points} fill={d.kind === 'stage' ? VENUE_COLORS.stage : VENUE_COLORS.block} strokeLinejoin="round" />
              {d.text?.length > 0 && (
                <text x={d.lx} y={d.ly} fontSize={fontFor(d.text[0], bbox(pts), d.kind === 'stage' ? 26 : 14, 0.78)} textAnchor="middle" dominantBaseline="central" fill={d.kind === 'stage' ? '#17201b' : '#c9cdbf'} fontWeight="800" fontFamily="Inter, sans-serif">
                  {d.text[0]}
                </text>
              )}
            </g>
          )
        })}

        {zones.map((z) => {
          const g = groups[z.group] || {}
          const { t, soldOut, free } = zoneState(z)
          const seated = z.kind === 'seated'
          const isFocus = focus === z.id
          const seatsLive = isFocus || zoomed // ghế bấm được
          const dim = (focus && !isFocus && !zoomed) || (highlight && z.group !== highlight)
          const picked = qty[z.id] || 0
          const active = activeZone === z.id
          const fill = soldOut ? VENUE_COLORS.sold : g.color
          const fs = fontFor(z.label, z.box)
          const price = t ? formatVND(t.price) : ''
          return (
            <g key={z.id} opacity={dim ? 0.25 : 1} style={{ transition: 'opacity 150ms' }}>
              <polygon
                points={z.shape.points}
                role={readOnly && !seated ? undefined : 'button'}
                tabIndex={(soldOut && !seated) || (readOnly && !seated) ? -1 : 0}
                aria-label={`${z.label}${price ? `, ${price}` : ''}, ${soldOut ? tr('hết vé') : seated ? tr('còn {{free}} ghế', { free }) : tr('còn {{free}} vé', { free })}`}
                aria-pressed={seated ? isFocus : active}
                onClick={(e) => {
                  e.stopPropagation()
                  if (!wasDrag()) clickZone(z)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    clickZone(z)
                  }
                }}
                fill={fill}
                fillOpacity={seated ? (isFocus ? 0.12 : 0.28) : 1}
                stroke={active ? '#8fd6ac' : picked ? '#ffffff' : seated ? fill : '#17201b'}
                strokeWidth={active ? 5 : picked ? 4 : 2}
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
                className={cn('outline-none transition-[filter]', soldOut && !seated ? 'cursor-not-allowed' : 'cursor-pointer hover:brightness-110 focus-visible:brightness-125')}
              >
                <title>{`${z.label}${price ? ` · ${price}` : ''} · ${soldOut ? tr('Hết vé') : seated ? tr('Còn {{free}} ghế', { free }) : tr('Còn {{free}} vé', { free })}`}</title>
              </polygon>
              {seated &&
                (seatsBySection[z.id] || []).map((s) => {
                  const sold = unavailable.has(s.id)
                  const on = selected.has(s.id)
                  const r = z.shape.seatR || 5
                  const clickable = seatsLive && !sold && !readOnly
                  const color = on ? VENUE_COLORS.selected : sold ? VENUE_COLORS.sold : g.color
                  return (
                    <g
                      key={s.id}
                      role={seatsLive ? 'button' : undefined}
                      aria-label={seatsLive ? `${s.label}${sold ? tr(' (đã bán)') : ''}` : undefined}
                      aria-pressed={seatsLive ? on : undefined}
                      pointerEvents={seatsLive ? 'auto' : 'none'}
                      onClick={(e) => {
                        e.stopPropagation()
                        if (wasDrag() || !seatsLive || readOnly) return
                        if (!isFocus) setFocusRaw(z.id) // bấm ghế khi đã tự phóng gần: chọn luôn khu đó, không dời khung nhìn
                        setInfo(s.id)
                        if (clickable) onToggleSeat?.(s.id)
                      }}
                      className={clickable ? 'cursor-pointer hover:brightness-125' : sold && seatsLive ? 'cursor-not-allowed' : undefined}
                    >
                      {seatsLive && <title>{`${s.label}${t ? ` · ${formatVND(t.price)}` : ''}${sold ? tr(' · Đã bán') : ''}`}</title>}
                      {s.type === 'accessible' ? (
                        <rect x={s.x - r} y={s.y - r} width={r * 2} height={r * 2} rx={r * 0.35} fill={color} stroke="#ffffff" strokeWidth={r * 0.25} />
                      ) : (
                        <circle cx={s.x} cy={s.y} r={r} fill={color} stroke={on ? '#ffffff' : '#17201b'} strokeWidth={r * 0.18} />
                      )}
                      {seatsLive && sold && (
                        <path d={`M${s.x - r * 0.45} ${s.y - r * 0.45} L${s.x + r * 0.45} ${s.y + r * 0.45} M${s.x + r * 0.45} ${s.y - r * 0.45} L${s.x - r * 0.45} ${s.y + r * 0.45}`} stroke="#c9cdbf" strokeWidth={r * 0.2} pointerEvents="none" />
                      )}
                    </g>
                  )
                })}
              {!seated && (
                <text x={z.shape.lx} y={z.shape.ly} fontSize={fs} textAnchor="middle" dominantBaseline="central" fill={soldOut ? '#c9cdbf' : g.ink ? '#17201b' : '#ffffff'} fontWeight="800" fontFamily="Inter, sans-serif" pointerEvents="none">
                  {z.label}
                  {(soldOut || picked > 0) && (
                    <tspan x={z.shape.lx} dy={fs * 1.05} fontSize={fs * 0.55} fontFamily="ui-monospace, monospace">
                      {soldOut ? tr('HẾT VÉ') : tr('✓ {{picked}} VÉ', { picked })}
                    </tspan>
                  )}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export default memo(VenueMap)

/** Chú thích dưới sơ đồ */
export function VenueLegend({ className }) {
  const { t: tr } = useTranslation()
  const item = (el, label) => (
    <span className="flex items-center gap-1.5">
      {el}
      {label}
    </span>
  )
  return (
    <p className={cn('flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted', className)}>
      {item(<span className="size-3 rounded-full border border-line bg-accent" />, tr('Còn chỗ (màu theo hạng)'))}
      {item(<span className="size-3 rounded-full border border-line" style={{ background: VENUE_COLORS.selected }} />, tr('Đang chọn'))}
      {item(<span className="size-3 rounded-full border border-line" style={{ background: VENUE_COLORS.sold }} />, tr('Đã bán / hết vé'))}
      {item(<span className="size-3 rounded-[3px] border border-white bg-ink" />, tr('Ghế xe lăn'))}
      <span>{tr('· Bấm khu ngồi để phóng tới, hoặc tự phóng to rồi bấm thẳng vào ghế')}</span>
    </p>
  )
}
