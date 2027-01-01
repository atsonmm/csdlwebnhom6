import { useCallback, useEffect, useState } from 'react'
import { api } from '@/services/api'
import { reviveEvent } from '@/utils/eventFormat'

/**
 * Chi tiết sự kiện theo slug từ GET /api/events/{slug} (PostgreSQL).
 * → { event, loading, error, reload }; event = null và error = null nếu không tồn tại / không công khai (404).
 * error ≠ null: mạng hoặc máy chủ lỗi, sự kiện có thể vẫn còn → cho người dùng bấm tải lại (reload).
 */
export function useEvent(slug) {
  const [state, setState] = useState({ slug: null, event: null, error: null })
  const [tries, setTries] = useState(0)
  const reload = useCallback(() => {
    setState({ slug: null, event: null, error: null })
    setTries((n) => n + 1)
  }, [])

  useEffect(() => {
    let alive = true
    api(`/events/${encodeURIComponent(slug)}`)
      .then((d) => alive && setState({ slug, event: reviveEvent(d), error: null }))
      .catch((err) => alive && setState({ slug, event: null, error: err.status === 404 ? null : err }))
    return () => {
      alive = false
    }
  }, [slug, tries])

  if (state.slug !== slug) return { event: null, loading: true, error: null, reload }
  return { event: state.event, loading: false, error: state.error, reload }
}

/**
 * Danh sách thẻ sự kiện từ GET /api/events (q, category, city, organizer, sort, limit).
 * → { events, loading, error, reload } — events là thẻ của API (dùng toTicketCard để hiển thị); reload: tải lại khi lỗi.
 */
export function useEvents(params) {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''))
  const path = `/events?${query}`
  const [state, setState] = useState({ path: null, events: [], error: null })
  const [tries, setTries] = useState(0)
  const reload = useCallback(() => {
    setState({ path: null, events: [], error: null })
    setTries((n) => n + 1)
  }, [])

  useEffect(() => {
    let alive = true
    api(path)
      .then((d) => alive && setState({ path, events: d.events, error: null }))
      .catch((err) => alive && setState({ path, events: [], error: err.message }))
    return () => {
      alive = false
    }
  }, [path, tries])

  return { events: state.events, loading: state.path !== path, error: state.error, reload }
}

/** Sự kiện mới do Ban tổ chức đăng (đã duyệt), mới duyệt trước. Lấy dư vì nơi hiển thị còn bỏ các suất đã diễn */
export function useCommunityEvents() {
  return useEvents({ organizer: 1, sort: 'reviewed', limit: 60 }).events
}
