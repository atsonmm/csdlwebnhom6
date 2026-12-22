import { formatVND } from '@/utils/format'
import { useTranslation } from 'react-i18next'

const DECOR_FILL = { stage: '#c9cdbf', screen: '#2a3a31', foh: '#2a3a31' }
const DECOR_TEXT = { stage: '#17201b', screen: '#9aa59b', foh: '#f0ece2', label: '#c9cdbf' }

/** Tâm để đặt chữ cho một hình */
function centerOf(shape) {
  if (shape.type === 'rect') return [shape.x + shape.w / 2, shape.y + shape.h / 2]
  if (shape.type === 'poly') {
    const pts = shape.points.split(/\s+/).map((p) => p.split(',').map(Number))
    const xs = pts.map((p) => p[0])
    const ys = pts.map((p) => p[1])
    return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
  }
  return [0, 0]
}

function Shape({ shape, ...props }) {
  if (shape.type === 'rect') return <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx="3" {...props} />
  if (shape.type === 'poly') return <polygon points={shape.points} strokeLinejoin="round" {...props} />
  return <path d={shape.d} {...props} />
}

function Label({ lines, x, y, fs = 18, fill, sub }) {
  const lh = fs * 1.05
  const top = y - ((lines.length - 1) * lh) / 2 - (sub ? lh / 3 : 0)
  return (
    <text textAnchor="middle" dominantBaseline="central" fill={fill} fontFamily="Inter, sans-serif" fontWeight="800" pointerEvents="none">
      {lines.map((t, i) => (
        <tspan key={i} x={x} y={top + i * lh} fontSize={fs}>
          {t}
        </tspan>
      ))}
      {sub && (
        <tspan x={x} y={top + lines.length * lh} fontSize={fs * 0.55} fontFamily="ui-monospace, monospace" fontWeight="700">
          {sub}
        </tspan>
      )}
    </text>
  )
}

/**
 * Sơ đồ khu vực: bấm vào khu để chọn.
 * tiers: hạng vé theo khu (đã có remaining của suất đang chọn)
 * active: khu đang mở; picked: { zoneId: qty } các khu đã chọn số lượng
 * highlight: nhóm giá đang được xem ở bảng giá → làm mờ các khu khác
 */
export default function ZoneMap({ map, tiers, active, picked, onPick, highlight }) {
  const { t: tr } = useTranslation()
  const byId = Object.fromEntries(tiers.map((t) => [t.id, t]))

  return (
    <svg viewBox={map.viewBox} className="block h-auto w-full select-none" role="group" aria-label={tr('Sơ đồ {{name}}', { name: map.name })}>
      {map.decor.map((d, i) => {
        const [cx, cy] = d.shape ? centerOf(d.shape) : [d.lx, d.ly]
        return (
          <g key={i}>
            {d.shape && <Shape shape={d.shape} fill={DECOR_FILL[d.kind]} />}
            {d.text?.length > 0 && <Label lines={d.text} x={d.lx ?? cx} y={d.ly ?? cy} fs={d.fs} fill={DECOR_TEXT[d.kind]} />}
          </g>
        )
      })}

      {map.zones.map((z) => {
        const t = byId[z.id]
        const g = map.groups[z.group]
        const soldOut = !t || t.remaining === 0
        const isActive = active === z.id
        const qty = picked[z.id] || 0
        const [cx, cy] = centerOf(z.shape)
        const select = () => !soldOut && onPick(z.id)

        return (
          <g
            key={z.id}
            role="button"
            tabIndex={soldOut ? -1 : 0}
            aria-disabled={soldOut}
            aria-pressed={isActive}
            aria-label={`${z.label}, ${t ? formatVND(t.price) : ''}, ${soldOut ? tr('hết vé') : tr('còn {{n}} vé', { n: t.remaining })}`}
            onClick={select}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                select()
              }
            }}
            opacity={highlight && z.group !== highlight ? 0.2 : 1}
            style={{ transition: 'opacity 150ms' }}
            className={soldOut ? 'cursor-not-allowed' : 'cursor-pointer outline-none transition-[filter] duration-150 hover:brightness-110 focus-visible:brightness-125'}
          >
            <title>{`${z.label} · ${t ? formatVND(t.price) : ''} · ${soldOut ? tr('Hết vé') : tr('Còn {{n}} vé', { n: t.remaining })}`}</title>
            <Shape
              shape={z.shape}
              fill={soldOut ? '#4b5a50' : g.color}
              stroke={isActive ? '#8fd6ac' : qty ? '#ffffff' : '#17201b'}
              strokeWidth={isActive ? 6 : qty ? 4 : 2}
            />
            <Label
              lines={z.text || [z.label]}
              x={z.lx ?? cx}
              y={z.ly ?? cy}
              fs={z.fs ?? 22}
              fill={soldOut ? '#c9cdbf' : g.ink ? '#17201b' : '#ffffff'}
              sub={soldOut ? tr('HẾT VÉ') : qty ? tr('✓ {{qty}} VÉ', { qty }) : undefined}
            />
          </g>
        )
      })}
    </svg>
  )
}
