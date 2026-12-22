import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '@/services/api'

const EMPTY = new Set()

/**
 * Lấy số vé còn lại thật của một suất diễn từ máy chủ và ghép vào event.tiers.
 * Với sự kiện bán theo ghế: trả thêm unavailableSeats (Set mã ghế không chọn được).
 */
export function useEventStock(event, showId = event.shows[0].id) {
  const [data, setData] = useState(null)

  const refresh = useCallback(
    () =>
      api(`/events/${event.slug}/availability?show=${encodeURIComponent(showId)}`)
        .then((d) =>
          setData({
            stock: Object.fromEntries(d.tiers.map((t) => [t.id, t.remaining])),
            held: Object.fromEntries(d.tiers.map((t) => [t.id, t.held ?? 0])), // vé tài khoản đang giữ ở suất này
            unavailable: new Set(d.unavailableSeats || []),
          }),
        )
        .catch(() => {}),
    [event.slug, showId],
  )

  useEffect(() => {
    setData(null)
    refresh()
  }, [refresh])

  const liveEvent = useMemo(
    () => (data ? { ...event, tiers: event.tiers.map((t) => ({ ...t, remaining: data.stock[t.id] ?? t.remaining, held: data.held[t.id] ?? 0 })) } : event),
    [event, data],
  )

  return { event: liveEvent, unavailableSeats: data?.unavailable ?? EMPTY, loaded: !!data, refresh }
}
