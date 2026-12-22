import { useCallback, useEffect, useState } from 'react'
import { getHold } from '@/services/checkout'

/**
 * Đơn đang giữ chỗ theo mã đơn (trang /dat-ve/:orderId/...): { hold, status, error, reload, setHold }.
 * status: 'loading' | 'ready' | 'expired' (410: hết hạn / đã nhả) | 'error'. setHold nhận hold mới từ máy chủ
 * (sau khi lưu câu trả lời) mà không gọi lại API.
 */
export function useCheckoutHold(orderId) {
  const [state, setState] = useState({ hold: null, status: 'loading', error: null })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!orderId) return undefined
    let alive = true
    getHold(orderId)
      .then((hold) => alive && setState({ hold, status: 'ready', error: null }))
      .catch((err) => alive && setState({ hold: null, status: err.status === 410 ? 'expired' : 'error', error: err.message }))
    return () => {
      alive = false
    }
  }, [orderId, tick])

  const reload = useCallback(() => setTick((n) => n + 1), [])
  const setHold = useCallback((hold) => setState({ hold, status: 'ready', error: null }), [])
  return { ...state, reload, setHold }
}
