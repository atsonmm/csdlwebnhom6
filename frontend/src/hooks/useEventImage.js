import { useEffect, useState } from 'react'
import { api } from '@/services/api'

/** Ảnh của thẻ vé theo slug (GET /api/events/{slug}): ưu tiên ảnh poster của sự kiện, nếu chưa có thì ảnh giới thiệu đầu tiên, rồi banner. Nhớ theo slug để không gọi lại. Lỗi → null (dùng ảnh giữ chỗ). */
const cache = new Map()

export function resetEventImageCache() {
  cache.clear()
}

function load(slug) {
  if (!cache.has(slug)) {
    cache.set(
      slug,
      (async () => {
        try {
          const d = await api(`/events/${encodeURIComponent(slug)}`)
          return d?.posterUrl || d?.introImages?.[0] || d?.bannerUrl || null
        } catch {
          return null
        }
      })(),
    )
  }
  return cache.get(slug)
}

export function useEventImage(slug) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    if (!slug) return undefined
    let alive = true
    load(slug).then((u) => alive && setUrl(u))
    return () => {
      alive = false
    }
  }, [slug])
  return url
}