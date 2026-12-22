import { useCallback, useEffect, useRef, useState } from 'react'

/* Bản nháp của form đang điền dở — giữ trong trình duyệt để tải lại trang (F5) không mất.
   session = true: sessionStorage (mất khi đóng tab); mặc định localStorage (còn cả khi tắt máy, hết hạn sau 7 ngày). */
const PREFIX = 'tn:draft:'
const MAX_AGE = 7 * 24 * 3600 * 1000

const store = (session) => {
  try {
    return session ? window.sessionStorage : window.localStorage
  } catch {
    return null // trình duyệt chặn lưu trữ → chạy như không có bản nháp
  }
}

export function readDraft(key, session = false) {
  try {
    const raw = store(session)?.getItem(PREFIX + key)
    if (!raw) return undefined
    const { at, value } = JSON.parse(raw)
    if (Date.now() - at > MAX_AGE) return undefined
    return value
  } catch {
    return undefined
  }
}

export function writeDraft(key, value, session = false) {
  try {
    store(session)?.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), value }))
  } catch {
    /* đầy bộ nhớ / bị chặn → bỏ qua */
  }
}

export function removeDraft(key, session = false) {
  try {
    store(session)?.removeItem(PREFIX + key)
  } catch {
    /* bỏ qua */
  }
}

/**
 * useState có lưu bản nháp. key null → state thường.
 * Trả về { value, set, clear, reset, restored }:
 *  - set: như setState, và bắt đầu lưu (chỉ lưu sau khi người dùng đã đổi gì đó, hoặc khi mở lại từ bản nháp)
 *  - clear(): xoá bản nháp (sau khi gửi xong / huỷ);  reset(v): xoá bản nháp và đặt lại giá trị
 *  - restored: lần mở này lấy lại từ bản nháp
 */
export function useDraftState(key, init, { session = false } = {}) {
  const [restoredValue] = useState(() => (key ? readDraft(key, session) : undefined))
  const wasRestored = restoredValue !== undefined && restoredValue !== null
  const [value, setValue] = useState(() => (wasRestored ? restoredValue : typeof init === 'function' ? init() : init))
  const [restored, setRestored] = useState(wasRestored)
  const dirty = useRef(wasRestored)

  const set = useCallback((v) => {
    dirty.current = true
    setValue(v)
  }, [])

  useEffect(() => {
    if (!key || !dirty.current) return
    if (value === null || value === undefined) removeDraft(key, session)
    else writeDraft(key, value, session)
  }, [key, value, session])

  const clear = useCallback(() => {
    dirty.current = false
    if (key) removeDraft(key, session)
  }, [key, session])

  const reset = useCallback(
    (v) => {
      clear()
      setRestored(false)
      setValue(v)
    },
    [clear],
  )

  return { value, set, clear, reset, restored }
}
