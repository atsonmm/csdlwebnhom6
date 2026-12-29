/* Render một trang trong đủ provider như App (Auth, Orders, Toast, Router) — dùng cho test trang */
import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '@/context/AuthProvider'
import { OrdersProvider } from '@/context/OrdersProvider'
import { ToastProvider } from '@/components/common/Toast'

/** also: [[path, element]] — thêm tuyến khác (vd. trang đích) để kiểm tra điều hướng */
export function renderPage(element, { path = '/', route = '/', also = [] } = {}) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>
        <AuthProvider>
          <OrdersProvider>
            <Routes>
              <Route path={path} element={element} />
              {also.map(([p, el]) => (
                <Route key={p} path={p} element={el} />
              ))}
            </Routes>
          </OrdersProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

/** api giả: map đường dẫn → dữ liệu (hoặc hàm (path, opts) → dữ liệu); không khớp → lỗi 404 */
export function fakeApi(routes) {
  return async (path, opts = {}) => {
    for (const [pattern, value] of Object.entries(routes)) {
      if (pattern === path || (pattern.endsWith('*') && path.startsWith(pattern.slice(0, -1)))) {
        return typeof value === 'function' ? value(path, opts) : structuredClone(value)
      }
    }
    const err = new Error('Không tìm thấy API')
    err.status = 404
    throw err
  }
}

/** Như fakeApi, thêm phòng chờ luôn còn chỗ (GET / POST / DELETE /events/{slug}/queue) — cho test trang chọn vé */
export function fakeBookingApi(routes) {
  const rest = fakeApi(routes)
  const turn = { state: 'active', code: 'HC-000001', ahead: 0, aheadAtJoin: 0, soldOut: false, pollAfter: 3,
    serverNow: '2099-01-01T00:00:00+07:00', pickUntil: '2099-01-01T00:05:00+07:00' }
  return async (path, opts) => (/^\/events\/[^/]+\/queue$/.test(path) ? turn : rest(path, opts))
}
