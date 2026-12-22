import { useCallback, useEffect, useState } from 'react'
import { api } from '@/services/api'

/*
 * Bảng câu hỏi của MỘT sự kiện (ban tổ chức) — gọi API nằm ở đây, component chỉ hiển thị.
 * GET/PUT /api/organizer/events/{id}/questions. PUT thay toàn bộ danh sách: 400 sai dữ liệu · 409 xoá / đổi loại câu đã có người trả lời.
 */

/** Tải câu hỏi đã lưu của sự kiện (eventId rỗng = sự kiện mới, chưa có gì để tải) → { questions, loading, error, reload } */
export function useEventQuestions(eventId) {
  const [state, setState] = useState({ id: null, questions: null, error: '' })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (eventId == null) return undefined
    let alive = true
    api(`/organizer/events/${eventId}/questions`)
      .then((d) => alive && setState({ id: eventId, questions: d.questions, error: '' }))
      .catch((err) => alive && setState({ id: eventId, questions: null, error: err.message }))
    return () => {
      alive = false
    }
  }, [eventId, tick])
  const reload = useCallback(() => {
    setState({ id: null, questions: null, error: '' })
    setTick((n) => n + 1)
  }, [])
  const settled = state.id === eventId
  return { questions: settled ? state.questions : null, error: settled ? state.error : '', loading: eventId != null && !settled, reload }
}

/** Lưu toàn bộ danh sách (thứ tự gửi lên = thứ tự hiển thị) → danh sách đã lưu, có id */
export const saveEventQuestions = (eventId, items) =>
  api(`/organizer/events/${eventId}/questions`, { method: 'PUT', body: { questions: items } }).then((d) => d.questions)
