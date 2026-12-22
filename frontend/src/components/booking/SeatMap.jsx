import { memo } from 'react'
import { formatVND } from '@/utils/format'
import { useTranslation } from 'react-i18next'
import { tx } from '@/i18n'

export const SEAT_COLORS = { selected: '#2fd27a', unavailable: '#4b5a50' }

/**
 * Sơ đồ ghế: bấm ghế để chọn / bỏ chọn.
 * Ghế còn trống tô màu theo hạng; đang chọn = xanh lá; không chọn được = xám.
 */
function SeatMap({ seatMap, tiers, unavailable, selected, onToggle, highlight }) {
  const { t: tr } = useTranslation()
  const tierById = Object.fromEntries(tiers.map((t) => [t.id, t]))
  const r = seatMap.radius

  return (
    <svg viewBox={`0 0 ${seatMap.width} ${seatMap.height}`} className="block h-auto w-full select-none" role="group" aria-label={tr('Sơ đồ ghế {{name}}', { name: seatMap.name })}>
      {/* Sân khấu */}
      <rect x={seatMap.stage.x} y={seatMap.stage.y} width={seatMap.stage.w} height={seatMap.stage.h} rx="4" fill="#c9cdbf" />
      <text
        x={seatMap.stage.x + seatMap.stage.w / 2}
        y={seatMap.stage.y + seatMap.stage.h / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="26"
        fontWeight="800"
        fontFamily="Inter, sans-serif"
        fill="#17201b"
      >
        {seatMap.stage.text}
      </text>

      {seatMap.labels.map((l) => (
        <text key={l.text} x={l.x} y={l.y} textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="ui-monospace, monospace" fill="#9aa59b" letterSpacing="3">
          {l.text}
        </text>
      ))}

      {seatMap.rowLabels.map((l, i) => (
        <text key={i} x={l.x} y={l.y} textAnchor="middle" dominantBaseline="central" fontSize="12" fontWeight="700" fontFamily="ui-monospace, monospace" fill="#9aa59b">
          {l.text}
        </text>
      ))}

      {seatMap.seats.map((s) => {
        const blocked = unavailable.has(s.id)
        const isSel = selected.has(s.id)
        const tier = tierById[s.group]
        const fill = isSel ? SEAT_COLORS.selected : blocked ? SEAT_COLORS.unavailable : tier?.color
        return (
          <g
            key={s.id}
            onClick={() => !blocked && onToggle(s.id)}
            opacity={highlight && s.group !== highlight && !isSel ? 0.15 : 1}
            className={blocked ? 'cursor-not-allowed' : 'cursor-pointer transition-[filter] hover:brightness-125'}
            aria-label={`${s.label}${blocked ? tx(' (đã bán)') : ''}`}
          >
            <title>{`${s.label} · ${tier?.name} · ${tier ? formatVND(tier.price) : ''}${blocked ? tx(' · Đã bán') : ''}`}</title>
            <circle cx={s.x} cy={s.y} r={r} fill={fill} stroke={isSel ? '#ffffff' : '#17201b'} strokeWidth={isSel ? 2.5 : 1.5} />
            {isSel ? (
              <path d={`M${s.x - r * 0.45} ${s.y} l${r * 0.32} ${r * 0.35} l${r * 0.6} -${r * 0.7}`} fill="none" stroke="#17201b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
            ) : blocked ? (
              <path d={`M${s.x - r * 0.4} ${s.y - r * 0.4} L${s.x + r * 0.4} ${s.y + r * 0.4} M${s.x + r * 0.4} ${s.y - r * 0.4} L${s.x - r * 0.4} ${s.y + r * 0.4}`} stroke="#c9cdbf" strokeWidth="1.5" pointerEvents="none" />
            ) : null}
          </g>
        )
      })}
    </svg>
  )
}

export default memo(SeatMap)
