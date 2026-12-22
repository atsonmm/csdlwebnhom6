import { useEffect, useState } from 'react'
import { api } from '@/services/api'

/* Sơ đồ khu / ghế từ GET /api/maps/{id} (cùng dạng object như ZONE_MAPS / getSeatMap cũ). Cache theo id. */
const cache = new Map()
const listeners = new Set() // các useMap đang hiển thị → báo khi một sơ đồ vừa được sửa

/** Chỉ dùng trong test */
export function resetMapCache() {
  cache.clear()
}

/** Bỏ sơ đồ khỏi cache (vừa sửa trong trình tạo sơ đồ của BTC) */
export function forgetMap(id) {
  cache.delete(id)
  for (const fn of listeners) fn(id) // nơi đang xem sơ đồ này tải lại ngay, không cần F5
}

/** { map, loading, error }; id rỗng (sự kiện chỉ chọn loại vé) → map null, không gọi API */
export function useMap(id) {
  const [state, setState] = useState(() => ({ id, map: id ? cache.get(id) ?? null : null, error: null }))
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const onForget = (changed) => changed === id && setVersion((v) => v + 1)
    listeners.add(onForget)
    return () => listeners.delete(onForget)
  }, [id])

  useEffect(() => {
    if (!id || cache.has(id)) {
      setState({ id, map: id ? cache.get(id) : null, error: null })
      return undefined
    }
    let alive = true
    api(`/maps/${encodeURIComponent(id)}`)
      .then((m) => {
        cache.set(id, m)
        if (alive) setState({ id, map: m, error: null })
      })
      .catch((err) => alive && setState({ id, map: null, error: err.message }))
    return () => {
      alive = false
    }
  }, [id, version])

  const current = state.id === id ? state : { map: id ? cache.get(id) ?? null : null, error: null }
  return { map: current.map, loading: Boolean(id) && !current.map && !current.error, error: current.error }
}
