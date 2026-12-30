import { useEffect } from 'react'
import { BrowserRouter, useLocation } from 'react-router-dom'
import ErrorBoundary from '@/components/common/ErrorBoundary'
import { ToastProvider } from '@/components/common/Toast'
import { AuthProvider } from '@/context/AuthProvider'
import { OrdersProvider } from '@/context/OrdersProvider'
import AppRoutes from '@/routes/AppRoutes'

// Tải lại trang (F5) thì về đầu trang: không để trình duyệt tự khôi phục vị trí cuộn cũ
window.history.scrollRestoration = 'manual'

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
    window.scrollTo({ top: 0, behavior: 'instant' }) // không chạy hiệu ứng cuộn (index.css đặt smooth) khi sang trang mới
  }, [pathname, hash])
  return null
}

/** Gốc ứng dụng: ErrorBoundary (màn báo lỗi chung) + router + các provider (toast, phiên đăng nhập, đơn hàng); đường dẫn ở routes/AppRoutes.jsx */
export default function App() {
  return (
    <ErrorBoundary>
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
    </ErrorBoundary>
  )
}
