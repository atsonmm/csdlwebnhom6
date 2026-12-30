import { useCallback, useEffect, useRef, useState } from 'react'
import { joinQueue, leaveQueue, pollQueue } from '@/services/queue'

const START = { status: 'joining', queue: null, error: '', gone: false }
const FINAL = new Set([400, 401, 403, 404, 409, 410]) // hỏi lại cũng vậy; lỗi khác (mất mạng, 503…) thì thử lại
const RETRY = 5
// Nhớ là đang chờ: điện thoại hay tự tải lại trang sau khi ngủ, lúc đó phải HỎI chỗ cũ chứ không lặng lẽ xếp lại cuối hàng
const seatKey = (slug, who) => `tn-hang-cho:${who}:${slug}`
// Tính ngay khi nhận trả lời, chỉ dùng hiệu hai mốc giờ của máy chủ: đồng hồ dựng lại sau đó vẫn đếm tiếp đúng
const withDeadline = (q) => (q.pickUntil ? { ...q, deadline: Date.now() + Date.parse(q.pickUntil) - Date.parse(q.serverNow) } : q)

/**
 * Chỗ của tôi trong phòng chờ của một sự kiện. `who` = mã người dùng, hoặc null khi chưa cần vào hàng.
 * status: 'joining' → 'active' (còn chỗ, vào thẳng) hoặc 'waiting' → 'turn' (vừa tới lượt, gọi enter() để vào);
 * 'none' = mất chỗ vì vắng mặt, 'closed' = không mua được nữa (xem error).
 * gone = trang sự kiện cũng không còn (bị huỷ / không tồn tại). queue.deadline = hạn chọn vé theo đồng hồ máy khách (ms).
 * join() trả về dữ liệu mới nhất, hoặc undefined khi lỗi.
 */
export function useEventQueue(slug, who) {
  const [state, setState] = useState(START)
  const loop = useRef(null)

  useEffect(() => {
    if (!who || !slug) return undefined
    let alive = true
    let busy = false
    let timer
    const key = seatKey(slug, who)
    let waiting = window.sessionStorage.getItem(key) !== null
    const first = waiting ? pollQueue : joinQueue
    setState(START)

    const ask = async (call) => {
      if (busy || !alive) return undefined
      busy = true
      clearTimeout(timer)
      try {
        const queue = withDeadline(await call(slug))
        if (!alive) return undefined
        const status = queue.state === 'active' && waiting ? 'turn' : queue.state
        waiting = queue.state === 'waiting'
        if (waiting) window.sessionStorage.setItem(key, queue.code)
        else window.sessionStorage.removeItem(key)
        setState({ status, queue, error: '', gone: false })
        // lệch ngẫu nhiên tới 1 giây để hàng trăm trang không hỏi cùng lúc
        if (waiting) timer = setTimeout(() => ask(pollQueue), (queue.pollAfter + Math.random()) * 1000)
        return queue
      } catch (err) {
        if (!alive) return undefined
        if (FINAL.has(err.status)) {
          waiting = false
          window.sessionStorage.removeItem(key)
          setState((s) => ({ ...s, status: 'closed', error: err.message, gone: err.status === 404 || err.status === 410 }))
        } else {
          setState((s) => ({ ...s, error: err.message })) // giữ nguyên số đang hiện
          timer = setTimeout(() => ask(call), RETRY * 1000)
        }
        return undefined
      } finally {
        busy = false
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible' && waiting) ask(pollQueue)
    }
    const stop = () => {
      alive = false
      clearTimeout(timer)
    }
    loop.current = { ask, stop }
    ask(first)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [slug, who])

  const join = useCallback(() => loop.current?.ask(joinQueue), [])
  const enter = useCallback(() => setState((s) => (s.status === 'turn' ? { ...s, status: 'active' } : s)), [])
  const leave = useCallback(() => {
    loop.current?.stop()
    window.sessionStorage.removeItem(seatKey(slug, who))
    return leaveQueue(slug).catch(() => {}) // không gọi được: máy chủ tự trả chỗ khi hết hạn
  }, [slug, who])

  return { ...state, join, enter, leave }
}
