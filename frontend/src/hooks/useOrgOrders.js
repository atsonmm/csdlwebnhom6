import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '@/services/api'

/** Chuỗi query bỏ các khoá rỗng: { q: '', page: 1 } → "page=1" */
export function toQuery(params) {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== '' && v !== null && v !== undefined) qs.set(k, String(v))
  return qs.toString()
}

/**
 * GET {path}?{params} — đổi params → bỏ kết quả của lần gọi cũ (không để phản hồi chậm ghi đè).
 * → { data, dataParams, error, loading, reload }; dataParams = tham số đã cho ra data (khi đang tải, data còn là của lần trước)
 */
export function useApiQuery(path, params) {
  const query = toQuery(params)
  const latest = useRef(params)
  latest.current = params
  const [state, setState] = useState({ data: null, error: '', loading: true })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    const asked = latest.current
    setState((s) => ({ ...s, loading: true }))
    api(`${path}?${query}`)
      .then((data) => alive && setState({ data, dataParams: asked, error: '', loading: false }))
      .catch((err) => alive && setState((s) => ({ ...s, error: err.message, loading: false })))
    return () => {
      alive = false
    }
  }, [path, query, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { ...state, reload }
}

/** Sổ đơn: q, eventId, status, from, to, page (Ban tổ chức: /organizer/orders, Admin: /admin/orders) */
export const useOrgOrders = (params, path = '/organizer/orders') => useApiQuery(path, params)
