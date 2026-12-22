import { useEffect, useRef, useState } from 'react'
import { centroid, pointsAttr } from '@/utils/venueGeometry'
import { WIDTH, rect } from './useMapEditor'

/* ==========================================================================
   KHUNG VẼ của trình dựng sơ đồ (SVG 1000 × height). Công cụ (tool):
   select  – bấm chọn; kéo khu / vật trang trí để di chuyển; kéo đỉnh để sửa hình; kéo chấm giữa cạnh để thêm đỉnh;
             kéo tay nắm xoay của khối ghế; khi "Sửa từng ghế" bật: bấm ghế → bỏ / xe lăn / bình thường
   polygon – bấm từng đỉnh, bấm lại đỉnh đầu (hoặc Enter / bấm đúp) để khép → khu đứng
   rect    – kéo một hình chữ nhật → khu đứng;  seats – bấm để đặt khối ghế
   stage / block – kéo hình chữ nhật → sân khấu / vật trang trí;  label – bấm để đặt nhãn chữ
   ========================================================================== */
const SNAP = 5
const snapV = (v, on) => (on ? Math.round(v / SNAP) * SNAP : Math.round(v * 10) / 10)
const DECOR_FILL = { stage: '#cdc6b8', block: '#3a352e' }

export default function BuilderCanvas({ ed, derived, tool, setTool, sel, setSel, seatEdit, snap, zoom, bgOpacity }) {
  const { spec } = ed
  const svg = useRef(null)
  const drag = useRef(null)
  const [draw, setDraw] = useState(null) // polygon: {points, hover}; rect-like: {start, cur}
  const H = spec.height

  const toSvg = (e) => {
    const pt = svg.current.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(svg.current.getScreenCTM().inverse())
    return [p.x, p.y]
  }
  const snapped = (e) => toSvg(e).map((v) => snapV(v, snap))

  /* ---------- vẽ mới ---------- */
  const finishPolygon = (points) => {
    setDraw(null)
    if (points.length >= 3) {
      const i = ed.addStanding(points)
      setSel({ type: 'zone', index: i })
      setTool('select')
    }
  }

  useEffect(() => {
    const onKey = (e) => {
      if (tool !== 'polygon' || !draw?.points) return
      if (e.key === 'Enter') finishPolygon(draw.points)
      if (e.key === 'Escape') setDraw(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setDraw(null), [tool])

  const onBgDown = (e) => {
    if (e.button !== 0) return
    const p = snapped(e)
    if (tool === 'select') return setSel(null)
    if (tool === 'polygon') {
      const pts = draw?.points || []
      if (pts.length >= 3 && Math.hypot(pts[0][0] - p[0], pts[0][1] - p[1]) < 14) return finishPolygon(pts)
      return setDraw({ points: [...pts, p], hover: p })
    }
    if (tool === 'seats') {
      const i = ed.addSeated(p[0], p[1])
      setSel({ type: 'zone', index: i })
      return setTool('select')
    }
    if (tool === 'label') {
      const i = ed.addDecor({ kind: 'label', label: 'NHÃN', x: p[0], y: p[1], size: 16 })
      setSel({ type: 'decor', index: i })
      return setTool('select')
    }
    if (['rect', 'stage', 'block'].includes(tool)) {
      svg.current.setPointerCapture(e.pointerId)
      setDraw({ start: p, cur: p })
    }
  }

  /* ---------- kéo thả ---------- */
  const startDrag = (e, info) => {
    if (e.button !== 0 || tool !== 'select') return
    e.stopPropagation()
    svg.current.setPointerCapture(e.pointerId)
    ed.checkpoint()
    drag.current = { ...info, from: toSvg(e) }
  }

  const onMove = (e) => {
    if (draw?.points) return setDraw((d) => ({ ...d, hover: snapped(e) }))
    if (draw?.start) return setDraw((d) => ({ ...d, cur: snapped(e) }))
    const d = drag.current
    if (!d) return
    const [x, y] = toSvg(e)
    const dx = snapV(x - d.from[0], snap)
    const dy = snapV(y - d.from[1], snap)
    if (d.kind === 'zone') ed.moveZone(d.index, d.orig, dx, dy)
    else if (d.kind === 'decor') ed.moveDecor(d.index, d.orig, dx, dy)
    else if (d.kind === 'vertex') {
      const pts = d.orig.map((q, k) => (k === d.vertex ? [snapV(q[0] + (x - d.from[0]), snap), snapV(q[1] + (y - d.from[1]), snap)] : q))
      if (d.target === 'zone') ed.setZone(d.index, { points: pts }, false)
      else ed.setDecor(d.index, { points: pts }, false)
    } else if (d.kind === 'rotate') {
      const { x: cx, y: cy } = d.orig
      const deg = (Math.atan2(y - cy, x - cx) * 180) / Math.PI + 90
      ed.setSeating(d.index, { rotation: Math.round(e.shiftKey ? deg : Math.round(deg / 5) * 5) }, false)
    }
  }

  const onUp = (e) => {
    if (draw?.start) {
      const [x0, y0] = draw.start
      const [x1, y1] = draw.cur
      setDraw(null)
      const w = Math.abs(x1 - x0)
      const h = Math.abs(y1 - y0)
      if (w >= 10 && h >= 10) {
        const pts = rect(Math.min(x0, x1), Math.min(y0, y1), w, h)
        if (tool === 'rect') setSel({ type: 'zone', index: ed.addStanding(pts) })
        else setSel({ type: 'decor', index: ed.addDecor({ kind: tool, label: tool === 'stage' ? 'SÂN KHẤU' : '', points: pts }) })
        setTool('select')
      }
    }
    drag.current = null
    if (svg.current?.hasPointerCapture?.(e.pointerId)) svg.current.releasePointerCapture(e.pointerId)
  }

  /* ---------- tay nắm của hình đang chọn ---------- */
  const handles = (points, target, index) => {
    const n = points.length
    return (
      <g>
        {points.map(([x, y], k) => {
          const [nx, ny] = points[(k + 1) % n]
          return (
            <circle
              key={`m${k}`}
              cx={(x + nx) / 2}
              cy={(y + ny) / 2}
              r={5}
              fill="#ffffff"
              fillOpacity={0.35}
              stroke="#8fd6ac"
              strokeWidth={1.5}
              className="cursor-copy"
              aria-label="Thêm đỉnh"
              onPointerDown={(e) => {
                // thêm đỉnh mới ở giữa cạnh rồi kéo luôn đỉnh đó
                const pts = [...points.slice(0, k + 1), [(x + nx) / 2, (y + ny) / 2], ...points.slice(k + 1)]
                startDrag(e, { kind: 'vertex', target, index, vertex: k + 1, orig: pts })
                if (target === 'zone') ed.setZone(index, { points: pts }, false)
                else ed.setDecor(index, { points: pts }, false)
              }}
            />
          )
        })}
        {points.map(([x, y], k) => (
          <rect
            key={`v${k}`}
            x={x - 6}
            y={y - 6}
            width={12}
            height={12}
            fill="#8fd6ac"
            stroke="#17201b"
            strokeWidth={2}
            className="cursor-move"
            onPointerDown={(e) => {
              setSel({ type: target, index, vertex: k })
              startDrag(e, { kind: 'vertex', target, index, vertex: k, orig: points })
            }}
          />
        ))}
      </g>
    )
  }

  const selZone = sel?.type === 'zone' ? spec.zones[sel.index] : null
  const selDecor = sel?.type === 'decor' ? spec.decor[sel.index] : null

  const cursor = tool === 'select' ? 'default' : 'crosshair'

  return (
    <div className="h-full overflow-auto overscroll-contain bg-[#17261e]">
      <div style={{ width: `${zoom * 100}%`, minWidth: 640 * zoom }} className="p-4">
        <svg
          ref={svg}
          viewBox={`0 0 ${WIDTH} ${H}`}
          className="block h-auto w-full touch-none select-none rounded-sm"
          style={{ cursor, aspectRatio: `${WIDTH} / ${H}` }}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onDoubleClick={() => tool === 'polygon' && draw?.points && finishPolygon(draw.points.slice(0, -1).length >= 3 ? draw.points.slice(0, -1) : draw.points)}
          role="application"
          aria-label="Khung vẽ sơ đồ"
        >
          <defs>
            <pattern id="grid-10" width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M10 0H0V10" fill="none" stroke="#ffffff" strokeOpacity="0.04" />
            </pattern>
            <pattern id="grid-100" width="100" height="100" patternUnits="userSpaceOnUse">
              <path d="M100 0H0V100" fill="none" stroke="#ffffff" strokeOpacity="0.1" />
            </pattern>
          </defs>
          <rect width={WIDTH} height={H} fill="#17201b" onPointerDown={onBgDown} />
          {spec.imageUrl && <image href={spec.imageUrl} x="0" y="0" width={WIDTH} height={H} preserveAspectRatio="xMidYMid meet" opacity={bgOpacity} pointerEvents="none" />}
          <rect width={WIDTH} height={H} fill="url(#grid-10)" pointerEvents="none" />
          <rect width={WIDTH} height={H} fill="url(#grid-100)" pointerEvents="none" />

          {spec.decor.map((d, i) => {
            const chosen = sel?.type === 'decor' && sel.index === i
            if (d.kind === 'label')
              return (
                <text
                  key={i}
                  x={d.x}
                  y={d.y}
                  fontSize={d.size}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={chosen ? '#8fd6ac' : '#9aa59b'}
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                  className={tool === 'select' ? 'cursor-move' : undefined}
                  onPointerDown={(e) => {
                    if (tool !== 'select') return onBgDown(e)
                    setSel({ type: 'decor', index: i })
                    startDrag(e, { kind: 'decor', index: i, orig: d })
                  }}
                >
                  {d.label || 'NHÃN'}
                </text>
              )
            const [cx, cy] = centroid(d.points)
            return (
              <g key={i}>
                <polygon
                  points={pointsAttr(d.points)}
                  fill={DECOR_FILL[d.kind]}
                  stroke={chosen ? '#8fd6ac' : 'none'}
                  strokeWidth={3}
                  className={tool === 'select' ? 'cursor-move' : undefined}
                  onPointerDown={(e) => {
                    if (tool !== 'select') return onBgDown(e)
                    setSel({ type: 'decor', index: i })
                    startDrag(e, { kind: 'decor', index: i, orig: d })
                  }}
                />
                {d.label && (
                  <text x={cx} y={cy} fontSize={d.kind === 'stage' ? 22 : 13} textAnchor="middle" dominantBaseline="central" fill={d.kind === 'stage' ? '#17201b' : '#cdc6b8'} fontWeight="800" pointerEvents="none">
                    {d.label}
                  </text>
                )}
              </g>
            )
          })}

          {spec.zones.map((z, i) => {
            const g = spec.groups[z.group] || spec.groups[0]
            const dv = derived[i]
            const chosen = sel?.type === 'zone' && sel.index === i
            const seated = z.kind === 'seated'
            const editingSeats = chosen && seated && seatEdit
            return (
              <g key={i}>
                <polygon
                  points={pointsAttr(dv.outline)}
                  fill={g.color}
                  fillOpacity={seated ? 0.18 : 0.85}
                  stroke={chosen ? '#8fd6ac' : seated ? g.color : '#17201b'}
                  strokeWidth={chosen ? 4 : 2}
                  strokeDasharray={seated && !z.points ? '6 4' : undefined}
                  strokeLinejoin="round"
                  className={tool === 'select' ? 'cursor-move' : undefined}
                  onPointerDown={(e) => {
                    if (tool !== 'select') return onBgDown(e)
                    setSel({ type: 'zone', index: i })
                    if (!editingSeats) startDrag(e, { kind: 'zone', index: i, orig: z })
                  }}
                />
                {seated &&
                  dv.seats.map((q) => (
                    <circle
                      key={q.key}
                      cx={q.x}
                      cy={q.y}
                      r={dv.r}
                      fill={q.removed ? 'none' : q.accessible ? '#ffffff' : g.color}
                      stroke={q.removed ? '#8c978d' : '#17201b'}
                      strokeWidth={q.removed ? 1 : dv.r * 0.15}
                      strokeDasharray={q.removed ? '2 2' : undefined}
                      pointerEvents={editingSeats ? 'auto' : 'none'}
                      className={editingSeats ? 'cursor-pointer hover:brightness-125' : undefined}
                      onPointerDown={(e) => {
                        e.stopPropagation()
                        ed.cycleSeat(i, q.key)
                      }}
                    >
                      {editingSeats && <title>{`Hàng ${q.row} · Ghế ${q.num}${q.removed ? ' · đã bỏ' : q.accessible ? ' · xe lăn' : ''}`}</title>}
                    </circle>
                  ))}
                {!seated && (
                  <text x={dv.center[0]} y={dv.center[1]} fontSize={16} textAnchor="middle" dominantBaseline="central" fill="#ffffff" stroke="#17201b" strokeWidth={3} paintOrder="stroke" fontWeight="800" pointerEvents="none">
                    {z.label}
                  </text>
                )}
              </g>
            )
          })}

          {/* tay nắm vẽ lên trên cùng */}
          {tool === 'select' && selZone && (selZone.kind === 'standing' || selZone.points) && !seatEdit && handles(selZone.points, 'zone', sel.index)}
          {tool === 'select' && selDecor && selDecor.kind !== 'label' && handles(selDecor.points, 'decor', sel.index)}
          {tool === 'select' && selZone?.kind === 'seated' && !seatEdit && (() => {
            const s = selZone.seating
            const a = (s.rotation * Math.PI) / 180
            const d = 40
            const hx = s.x + d * Math.sin(a)
            const hy = s.y - d * Math.cos(a)
            return (
              <g>
                <line x1={s.x} y1={s.y} x2={hx} y2={hy} stroke="#8fd6ac" strokeWidth={2} strokeDasharray="4 3" pointerEvents="none" />
                <circle
                  cx={hx}
                  cy={hy}
                  r={8}
                  fill="#8fd6ac"
                  stroke="#17201b"
                  strokeWidth={2}
                  className="cursor-grab"
                  aria-label="Xoay khối ghế"
                  onPointerDown={(e) => startDrag(e, { kind: 'rotate', index: sel.index, orig: s })}
                >
                  <title>Kéo để xoay (giữ Shift để xoay tự do)</title>
                </circle>
              </g>
            )
          })()}

          {/* hình đang vẽ */}
          {draw?.points && (
            <g pointerEvents="none">
              <polyline points={pointsAttr([...draw.points, draw.hover])} fill="#8fd6ac" fillOpacity={0.15} stroke="#8fd6ac" strokeWidth={2} strokeDasharray="6 4" />
              {draw.points.map(([x, y], k) => (
                <circle key={k} cx={x} cy={y} r={k === 0 ? 7 : 4} fill={k === 0 ? '#8fd6ac' : '#ffffff'} />
              ))}
            </g>
          )}
          {draw?.start && (
            <rect
              x={Math.min(draw.start[0], draw.cur[0])}
              y={Math.min(draw.start[1], draw.cur[1])}
              width={Math.abs(draw.cur[0] - draw.start[0])}
              height={Math.abs(draw.cur[1] - draw.start[1])}
              fill="#8fd6ac"
              fillOpacity={0.15}
              stroke="#8fd6ac"
              strokeWidth={2}
              strokeDasharray="6 4"
              pointerEvents="none"
            />
          )}
        </svg>
      </div>
    </div>
  )
}
