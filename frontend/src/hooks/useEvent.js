import { useEffect, useState } from 'react'
import { api } from '@/services/api'
import { reviveEvent } from '@/utils/eventFormat'

/**
 * Chi tiết sự kiện theo slug từ GET /api/events/{slug} (PostgreSQL).
 * → { event, loading }; event = null nếu không tồn tại / không công khai.
 */
export function useEvent(slug) {
  const [state, setState] = useState({ slug: null, event: null })

  useEffect(() => {
    let alive = true
    api(`/events/${encodeURIComponent(slug)}`)
      .then((d) => alive && setState({ slug, event: reviveEvent(d) }))
      .catch(() => alive && setState({ slug, event: null }))
    return () => {
      alive = false
    }
  }, [slug])

  if (state.slug !== slug) return { event: null, loading: true }
  return { event: state.event, loading: false }
}

/**
 * Danh sách thẻ sự kiện từ GET /api/events (q, category, city, organizer, sort, limit).
 * → { events, loading, error } — events là thẻ của API (dùng toTicketCard để hiển thị).
 */
export function useEvents(params) {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''))
  const path = `/events?${query}`
  const [state, setState] = useState({ path: null, events: [], error: null })

  useEffect(() => {
    let alive = true
    api(path)
      .then((d) => alive && setState({ path, events: d.events, error: null }))
      .catch((err) => alive && setState({ path, events: [], error: err.message }))
    return () => {
      alive = false
    }
  }, [path])

  return { events: state.events, loading: state.path !== path, error: state.error }
}

/** Sự kiện mới do Ban tổ chức đăng (đã duyệt), mới duyệt trước */
export function useCommunityEvents() {
  return useEvents({ organizer: 1, sort: 'reviewed', limit: 12 }).events
}
