import { useEffect, useState } from 'react'
import { api } from '@/services/api'
import { sortEvents } from '@/utils/eventFilter'
import { normalizeVi } from '@/utils/utils'

const WAIT_MS = 300
const MAX = 5
export const MIN_CHARS = 2

const words = (s) => normalizeVi(s).split(/[^a-z0-9]+/).filter(Boolean)
/** Mọi từ đã gõ đều là phần đầu của một từ trong text (không dấu): "anh" khớp "Anh", "Ánh" nhưng không khớp "Thành" */
const matches = (typed, text) => {
  const list = words(text)
  return typed.every((w) => list.some((x) => x.startsWith(w)))
}

/**
 * Máy chủ tìm rộng (cả mô tả, cả giữa từ) nên lọc lại cho gợi ý: chỉ giữ sự kiện khớp ở tên, nơi diễn hoặc thành phố;
 * khớp ở tên đứng trước, trong mỗi nhóm thì đã diễn ra xếp sau.
 */
export function pickSuggestions(events, text) {
  const typed = words(text)
  const byTitle = (e) => matches(typed, e.title)
  const found = sortEvents(events).filter((e) => typed.length && matches(typed, `${e.title} ${e.venue} ${e.city}`))
  return [...found.filter(byTitle), ...found.filter((e) => !byTitle(e))].slice(0, MAX)
}

/**
 * Sự kiện khớp với chữ đang gõ: từ 2 ký tự, ngừng gõ một nhịp mới hỏi máy chủ; tối đa 5.
 * Đang chờ thì giữ danh sách trước đó cho khỏi nháy; lỗi mạng → không có gợi ý (Enter vẫn tìm được).
 */
export function useEventSuggestions(text, enabled) {
  const term = text.trim()
  const active = enabled && term.length >= MIN_CHARS
  const [events, setEvents] = useState([])

  useEffect(() => {
    if (!active) {
      setEvents([])
      return
    }
    let alive = true
    const timer = setTimeout(() => {
      api(`/events?${new URLSearchParams({ q: term, limit: 200 })}`)
        .then((d) => alive && setEvents(pickSuggestions(d.events, term)))
        .catch(() => alive && setEvents([]))
    }, WAIT_MS)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [term, active])

  return active ? events : []
}
