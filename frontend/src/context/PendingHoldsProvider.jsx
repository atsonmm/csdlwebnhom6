import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/context/AuthProvider'
import { getActiveHolds } from '@/services/checkout'

const PendingHoldsContext = createContext({ holds: [], reload: () => {} })

/**
 * Đơn đang giữ chỗ, chờ thanh toán của người đăng nhập: dùng chung cho chấm đỏ ở menu và khối "Chờ thanh toán".
 * Tải lại khi đổi trang, khi quay lại tab trình duyệt và khi đơn gần nhất hết giờ.
 */
export function PendingHoldsProvider({ children }) {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const [holds, setHolds] = useState([])
  const latest = useRef(0) // chỉ nhận kết quả của lần tải mới nhất (đổi tài khoản, chuyển trang nhanh)
  const userId = user?.id

  const reload = useCallback(() => {
    const turn = ++latest.current
    if (!userId) {
      setHolds([])
      return Promise.resolve()
    }
    // Lỗi mạng: giữ danh sách đang có
    return getActiveHolds().then((list) => turn === latest.current && setHolds(list)).catch(() => {})
  }, [userId])

  useEffect(() => {
    reload()
  }, [reload, pathname])
  useEffect(() => {
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [reload])

  // Đơn sắp hết giờ nhất (máy chủ xếp đầu) hết hạn → tải lại, chấm đỏ tự tắt dù không mở trang Vé của tôi
  useEffect(() => {
    if (!holds.length) return undefined
    const left = Date.parse(holds[0].expiresAt) - Date.parse(holds[0].serverNow)
    const timer = setTimeout(reload, Math.max(0, left) + 1000)
    return () => clearTimeout(timer)
  }, [holds, reload])

  const value = useMemo(() => ({ holds, reload }), [holds, reload])
  return <PendingHoldsContext.Provider value={value}>{children}</PendingHoldsContext.Provider>
}

export const usePendingHolds = () => useContext(PendingHoldsContext)
