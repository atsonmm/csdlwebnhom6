import { useEffect, useRef, useState } from 'react'

/**
 * Giữ màn hình sáng khi `active` (Screen Wake Lock API). Xin lại khi tab hiện trở lại (trình duyệt tự nhả khi tab ẩn).
 * Không hỗ trợ / bị từ chối → { held: false }, không ném lỗi.
 */
export function useWakeLock(active) {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator
  const [held, setHeld] = useState(false)
  const sentinel = useRef(null)

  useEffect(() => {
    if (!active || !supported) return undefined
    let alive = true
    const acquire = async () => {
      try {
        const s = await navigator.wakeLock.request('screen')
        if (!alive) {
          s.release?.()
          return
        }
        sentinel.current = s
        setHeld(true)
        s.addEventListener?.('release', () => {
          if (sentinel.current === s) {
            sentinel.current = null
            if (alive) setHeld(false)
          }
        })
      } catch {
        if (alive) setHeld(false)
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !sentinel.current) acquire()
    }
    acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVisible)
      const s = sentinel.current
      sentinel.current = null
      try {
        s?.release?.()?.catch?.(() => {})
      } catch {
        /* đã nhả */
      }
      setHeld(false)
    }
  }, [active, supported])

  return { supported, held }
}