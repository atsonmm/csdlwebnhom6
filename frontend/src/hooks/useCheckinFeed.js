import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '@/services/api'

/**
 * Lượt soát vé đã lưu trên máy chủ (GET /organizer/checkins): các lượt gần nhất (mới nhất trước) + tiến độ từng suất.
 * Tự tải lại mỗi `pollMs` khi tab đang hiện và khi quay lại tab — nhờ đó máy tính thấy vé nhân viên vừa soát bằng điện thoại ở cổng.
 * Lỗi (mạng, quyền…) → giữ dữ liệu cũ, đặt `error`.
 */
export function useCheckinFeed({ limit = 50, pollMs = 8000 } = {}) {
  const [state, setState] = useState({ items: [], shows: [], loaded: false, error: null })
  const alive = useRef(true)

  const reload = useCallback(async () => {
    try {
      const d = await api(`/organizer/checkins?limit=${limit}`)
      if (alive.current) setState({ items: d.items ?? [], shows: d.shows ?? [], loaded: true, error: null })
    } catch (err) {
      if (alive.current) setState((s) => ({ ...s, loaded: true, error: err.message || 'Không tải được' }))
    }
  }, [limit])

  useEffect(() => {
    alive.current = true
    reload()
    const tick = () => document.visibilityState !== 'hidden' && reload()
    const id = pollMs ? setInterval(tick, pollMs) : null
    document.addEventListener('visibilitychange', tick)
    return () => {
      alive.current = false
      if (id) clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [reload, pollMs])

  return { ...state, reload }
}