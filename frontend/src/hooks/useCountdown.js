import { useEffect, useState } from 'react'

/** Đếm ngược tới thời điểm `target` (timestamp ms). target = null → không chạy */
export function useCountdown(target) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!target) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [target])

  if (!target) return { diff: 0, days: 0, hours: 0, minutes: 0, seconds: 0, done: false }
  const diff = Math.max(0, target - now)
  return {
    diff,
    days: Math.floor(diff / 864e5),
    hours: Math.floor(diff / 36e5) % 24,
    minutes: Math.floor(diff / 6e4) % 60,
    seconds: Math.floor(diff / 1e3) % 60,
    done: diff === 0,
  }
}
