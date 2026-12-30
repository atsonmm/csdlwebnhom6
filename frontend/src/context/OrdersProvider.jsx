import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '@/services/api'
import { useAuth } from '@/context/AuthProvider'

const OrdersContext = createContext(null)

/** Đơn hàng của tài khoản đang đăng nhập — đọc/ghi qua API máy chủ */
export function OrdersProvider({ children }) {
  const { user } = useAuth()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false) // lần tải gần nhất bị lỗi: đừng báo "chưa có vé nào"

  useEffect(() => {
    if (!user) {
      setOrders([])
      return
    }
    let alive = true
    setLoading(true)
    api('/orders')
      .then((d) => {
        if (!alive) return
        setOrders(d.orders)
        setFailed(false)
      })
      .catch(() => alive && setFailed(true))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [user])

  /** Tải lại im lặng (không hiện vòng xoay): giờ soát vé, đơn bị hoàn do Ban tổ chức huỷ sự kiện… */
  const reload = useCallback(() => {
    if (!user) return Promise.resolve()
    return api('/orders')
      .then((d) => {
        setOrders(d.orders)
        setFailed(false)
      })
      .catch(() => setFailed(true))
  }, [user])

  /** Tạo đơn trên máy chủ (máy chủ tự tính giá & trừ vé). Lỗi → ném ApiError */
  const createOrder = useCallback(async (payload) => {
    const { order } = await api('/orders', { method: 'POST', body: payload })
    setOrders((prev) => [order, ...prev])
    return order
  }, [])

  /** Đưa đơn vừa thanh toán (POST /orders/{id}/confirm) vào danh sách "Vé của tôi" mà không cần tải lại */
  const addOrder = useCallback((order) => setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]), [])

  const value = useMemo(() => ({ orders, loading, failed, createOrder, addOrder, reload }), [orders, loading, failed, createOrder, addOrder, reload])
  return <OrdersContext.Provider value={value}>{children}</OrdersContext.Provider>
}

export const useOrders = () => useContext(OrdersContext)
