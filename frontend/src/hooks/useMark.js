import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/context/AuthProvider'
import { useToast } from '@/components/common/Toast'
import { api } from '@/services/api'

/**
 * Nút bật / tắt lưu vào tài khoản: kind = 'events' (lưu sự kiện) | 'reminders' (nhắc mở bán) | 'organizers' (theo dõi).
 * → [on, toggle]. Chưa đăng nhập thì mở hộp đăng nhập rồi làm tiếp. Chỉ đổi nút khi máy chủ đã lưu xong.
 * id rỗng (bản xem trước, đơn vị không có hồ sơ) → không gọi máy chủ.
 */
export function useMark(kind, id, { added, removed }) {
  const { user, requireAuth } = useAuth()
  const toast = useToast()
  const [state, setState] = useState({ key: null, on: false })
  const busy = useRef(false)
  const userId = user?.id
  const key = userId && id ? `${userId}|${kind}|${id}` : null
  const on = key !== null && state.key === key && state.on

  useEffect(() => {
    if (!key) return undefined
    let alive = true
    api('/saved/ids')
      // vừa bấm xong thì giữ kết quả của lần bấm, không để câu trả lời cũ ghi đè
      .then((d) => alive && setState((s) => (s.key === key ? s : { key, on: d[kind].includes(id) })))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [key, kind, id])

  const toggle = useCallback(
    () =>
      requireAuth(async () => {
        if (busy.current || !id) return
        busy.current = true
        try {
          const res = await api(`/saved/${kind}/${encodeURIComponent(id)}`, { method: on ? 'DELETE' : 'PUT' })
          setState((s) => ({ key: key ?? s.key, on: res.on }))
          toast(res.on ? added : removed)
        } catch (err) {
          toast(err.message)
        } finally {
          busy.current = false
        }
      }),
    [requireAuth, kind, id, on, key, toast, added, removed],
  )
  return [on, toggle]
}
