import { useMemo } from 'react'
import { useMap } from '@/hooks/useMap'
import MapCanvas from '@/components/booking/MapCanvas'
import SeatMap from '@/components/booking/SeatMap'
import ZoneMap from '@/components/booking/ZoneMap'
import VenueMap, { VenueLegend } from '@/components/booking/VenueMap'

const toInt = (v) => Number(String(v ?? '').replace(/\D/g, '')) || 0
const NOOP_SET = new Set()

/** Vẽ một sơ đồ (JSON như GET /api/maps/{id}) bằng chính ZoneMap / SeatMap của khán giả, giá theo `prices` */
export function MapView({ map, prices = {}, title }) {
  const tiers = useMemo(() => {
    if (map.format === 'vector') {
      // khu đứng: hạng = khu; khu ngồi: hạng = nhóm (giống hạng vé máy chủ sinh khi tạo sự kiện)
      const standing = (map.zones || []).filter((z) => z.kind === 'standing').map((z) => ({ id: z.id, name: z.label, group: z.group, price: toInt(prices[z.group]), remaining: z.cap }))
      const seated = Object.entries(map.groups).map(([id, g]) => ({ id, name: g.label, group: id, seated: true, price: toInt(prices[id]), remaining: 1 }))
      return [...standing, ...seated]
    }
    if (map.kind === 'zones')
      return (map.zones || []).map((z) => ({ id: z.id, name: z.label, color: map.groups[z.group]?.color, price: toInt(prices[z.group]), remaining: z.cap || 1 }))
    return Object.entries(map.groups).map(([id, g]) => ({ id, name: g.label, color: g.color, price: toInt(prices[id]) }))
  }, [map, prices])

  if (map.format === 'vector') {
    return (
      <div className="space-y-2">
        <p className="text-lg font-semibold">{title ?? `Xem trước · ${map.name}`}</p>
        <VenueMap map={map} tiers={tiers} readOnly />
        <VenueLegend />
      </div>
    )
  }

  if (map.imageUrl) {
    // Sơ đồ ảnh: ảnh BTC tải lên, chỉ để xem — người mua chọn khu / ghế trong danh sách
    return (
      <div className="overflow-hidden rounded-sm border border-line bg-ink">
        <p className="border-b border-bg/10 px-4 py-2.5 text-center text-lg text-bg font-semibold">{title ?? `Xem trước · ${map.name}`}</p>
        <img src={map.imageUrl} alt={`Sơ đồ ${map.name}`} className="block h-auto w-full bg-surface" />
      </div>
    )
  }

  return (
    <MapCanvas title={title ?? `Xem trước · ${map.name}`} subtitle="Khách sẽ thấy sơ đồ này khi mua vé" minWidth={map.kind === 'seats' && map.width > 700 ? 720 : 460}>
      {map.kind === 'zones' ? (
        <ZoneMap map={map} tiers={tiers} picked={{}} onPick={() => {}} />
      ) : (
        <SeatMap seatMap={map} tiers={tiers} unavailable={NOOP_SET} selected={NOOP_SET} onToggle={() => {}} />
      )}
    </MapCanvas>
  )
}

/** Sơ đồ đã lưu theo mã (GET /api/maps/{id}) */
export function MapPreview({ mapId, prices }) {
  const { map, loading, error } = useMap(mapId)
  if (error) return <p className="text-sm font-semibold text-danger">{error}</p>
  if (!map) return <p className="py-10 text-center text-sm text-muted">{loading ? 'Đang tải sơ đồ…' : ''}</p>
  return <MapView map={map} prices={prices} />
}
