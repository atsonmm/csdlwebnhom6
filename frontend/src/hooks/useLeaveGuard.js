import { useCallback, useLayoutEffect, useRef, useState } from 'react'

/** Đích đặc biệt: người dùng bấm nút Quay lại của trình duyệt (trang tự quyết định đưa về đâu) */
export const LEAVE_BACK = '__back__'

/**
 * Chặn rời trang đếm giờ khi đang giữ vé: hỏi "Hủy đơn hàng?" trước khi đi (spec 2026-11-11, mục 8).
 * App dùng BrowserRouter nên không có useBlocker của react-router → tự bắt ba đường rời trang:
 *   1. click vào liên kết nội bộ (pha capture, chạy trước <Link> của router),
 *   2. nút Quay lại (popstate; một mục lịch sử "chặn" được đẩy sẵn để Quay lại không rời hẳn khỏi trang),
 *   3. đóng tab / tải lại (beforeunload — trình duyệt chỉ cho hộp xác nhận mặc định; đơn tự hết hạn sau 15 phút).
 * Liên kết nằm trong phần tử có `data-leave-free` thì KHÔNG bị chặn (đi thẳng, không hỏi).
 * `onBack` (tuỳ chọn): bước TRONG luồng (vd. Thanh toán → Bảng câu hỏi) — nút Quay lại chạy hàm này thay vì mở hộp thoại, vẫn giữ chặn.
 * `request(đích)` mở hộp thoại cho một lối thoát bằng code. `leave()` gọi onConfirm(đích) (nhả đơn + điều hướng) rồi thôi chặn.
 * Trả { open, busy, request, stay, leave }.
 */
export function useLeaveGuard({ enabled, onConfirm, onBack }) {
  const [target, setTarget] = useState(null)
  const [busy, setBusy] = useState(false)
  const released = useRef(false) // đã rời đi: không chặn lần điều hướng của chính mình
  const confirmRef = useRef(onConfirm)
  confirmRef.current = onConfirm
  const backRef = useRef(onBack)
  backRef.current = onBack
  const active = enabled && !released.current

  // layout effect: bộ chặn sẵn sàng ngay khi trang hiện, không hở một nhịp (máy chậm bấm Quay lại sớm là lọt)
  useLayoutEffect(() => {
    if (!active) return undefined

    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return
      if (a.closest('[data-leave-free]')) return // vùng được miễn hỏi (vd. logo ở header khung thanh toán)
      const url = new URL(a.href, window.location.href)
      if (url.origin !== window.location.origin) return
      if (url.pathname + url.search === window.location.pathname + window.location.search) return
      e.preventDefault()
      e.stopPropagation()
      setTarget(url.pathname + url.search + url.hash)
    }
    const guardEntry = () => window.history.pushState({ tnGuard: true }, '', window.location.href)
    const onPopState = () => {
      guardEntry() // ở lại trang: đẩy lại mục chặn để lần Quay lại sau vẫn bị bắt
      if (backRef.current) backRef.current()
      else setTarget(LEAVE_BACK)
    }
    const onUnload = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }

    guardEntry()
    document.addEventListener('click', onClick, true)
    window.addEventListener('popstate', onPopState)
    window.addEventListener('beforeunload', onUnload)
    return () => {
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [active])

  const request = useCallback((to) => setTarget(to), [])
  const stay = useCallback(() => setTarget(null), [])
  const leave = useCallback(async () => {
    if (target === null) return
    setBusy(true)
    try {
      await confirmRef.current(target)
      released.current = true
      setTarget(null)
    } finally {
      setBusy(false)
    }
  }, [target])

  return { open: target !== null, busy, request, stay, leave }
}
