import { useEffect } from 'react'
import { BrowserRouter, useLocation } from 'react-router-dom'
import { ToastProvider } from '@/components/common/Toast'
import { AuthProvider } from '@/context/AuthProvider'
import { OrdersProvider } from '@/context/OrdersProvider'
import AppRoutes from '@/routes/AppRoutes'

/** Cuộn lên đầu khi đổi trang; nếu URL có #id thì cuộn tới phần tử đó */
function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const t = setTimeout(() => {
        document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 80)
      return () => clearTimeout(t)
    }
    window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

/** Gốc ứng dụng: router + các provider (toast, phiên đăng nhập, đơn hàng); đường dẫn ở routes/AppRoutes.jsx */
export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <OrdersProvider>
            <ScrollManager />
            <AppRoutes />
          </OrdersProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
