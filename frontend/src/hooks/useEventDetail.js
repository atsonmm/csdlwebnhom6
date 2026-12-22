import { useCallback, useEffect, useState } from 'react'
import { api } from '@/services/api'

/* Chi tiết một sự kiện cho ngăn kéo dashboard (GET /organizer/events/{id}).
   Chỉ gọi khi ngăn kéo mở (id khác null); giữ kết quả theo id để mở lại hiện ngay.
   `version` (vd. "số vé bán|doanh thu" của dòng tóm tắt) đổi → tải lại, trong lúc chờ vẫn hiện số cũ. */
const cache = new Map() // id → { version, detail }

/** Chỉ dùng trong test */
export function resetEventDetailCache() {
  cache.clear()
}

/** Bỏ số liệu đã nhớ của một sự kiện (sau khi sửa / huỷ) → lần mở ngăn kéo sau tải lại */
export function forgetEventDetail(id) {
  cache.delete(id)
}

export function useEventDetail(id, version = '') {
  const [state, setState] = useState({ id: null, detail: null, error: '' })

  const load = useCallback(() => {
    if (id == null) return Promise.resolve()
    return api(`/organizer/events/${id}`)
      .then((d) => {
        cache.set(id, { version, detail: d })
        setState({ id, detail: d, error: '' })
      })
      .catch((err) => setState({ id, detail: cache.get(id)?.detail ?? null, error: err.message }))
  }, [id, version])

  useEffect(() => {
    if (id != null && cache.get(id)?.version !== version) load()
  }, [id, version, load])

  if (id == null) return { detail: null, loading: false, error: '', reload: load }
  const detail = (state.id === id && state.detail) || cache.get(id)?.detail || null
  const error = state.id === id ? state.error : ''
  return { detail, loading: !detail && !error, error, reload: load }
}
