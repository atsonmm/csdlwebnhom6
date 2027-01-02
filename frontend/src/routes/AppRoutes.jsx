import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import CheckoutLayout from '@/components/layout/CheckoutLayout'
import Layout from '@/components/layout/Layout'
import { POLICIES } from '@/constants/policies'
import AdminDashboard from '@/pages/Admin/AdminDashboard'
import BlogListPage from '@/pages/Blog/BlogListPage'
import BlogPostPage from '@/pages/Blog/BlogPostPage'
import CityPage from '@/pages/City/CityPage'
import OrganizerProfilePage from '@/pages/Profile/OrganizerProfilePage'
import ProfilePage from '@/pages/Profile/ProfilePage'
import BookingPage from '@/pages/Booking/BookingPage'
import PaymentPage from '@/pages/Booking/PaymentPage'
import QrPayPage from '@/pages/Booking/QrPayPage'
import QuestionPage from '@/pages/Booking/QuestionPage'
import EventPage from '@/pages/Event/EventPage'
import HomePage from '@/pages/Home/HomePage'
import MyTicketsPage from '@/pages/MyTickets/MyTicketsPage'
import OrderDetailPage from '@/pages/MyTickets/OrderDetailPage'
import PrintTicketsPage from '@/pages/MyTickets/PrintTicketsPage'
import NotFoundPage from '@/pages/NotFound/NotFoundPage'
import OrganizerDashboard from '@/pages/Organizer/OrganizerDashboard'
import GatePage from '@/pages/Organizer/gate/GatePage'
import ImageCreditsPage from '@/pages/Policy/ImageCreditsPage'
import PolicyPage from '@/pages/Policy/PolicyPage'
import EventResalePage from '@/pages/Resale/EventResalePage'
import ResaleMarketPage from '@/pages/Resale/ResaleMarketPage'
import ResaleWithdrawPage, { ResalePayoutPage } from '@/pages/Resale/ResaleWithdrawPage'
import SellerResalePage from '@/pages/Resale/SellerResalePage'
import SavedPage from '@/pages/Saved/SavedPage'
import EventListPage from '@/pages/Search/EventListPage'
import { eventListPath, readEventFilter } from '@/utils/eventFilter'

const NO_FILTER = { category: null, query: '' }

/** Trang dành cho khách mua vé: có Header + Footer */
function PublicSite() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Bộ lọc nằm trên địa chỉ trang /su-kien (danh mục ở header, từ khoá ở ô tìm kiếm); trang khác thì không lọc
  const [params] = useSearchParams()
  const filter = readEventFilter(params)
  const onList = pathname === '/su-kien'
  const { category, query } = onList ? filter : NO_FILTER
  // "Tất cả" chỉ sáng ở trang tất cả sự kiện (không danh mục, không từ khoá)
  const activeCategory = category ?? (onList && !query ? 'all' : null)
  // Đổi danh mục giữ các ô lọc đang bật; bấm danh mục đang chọn hoặc "Tất cả" → trang tất cả sự kiện, bỏ mọi bộ lọc
  const changeCategory = (id) => {
    navigate(eventListPath(id && onList ? { ...filter, category: id, page: 1 } : { category: id }))
    window.scrollTo({ top: 0 })
  }
  // Link cũ đã gửi đi: /?danh-muc=nhac-song → trang danh sách
  if (pathname === '/' && filter.category) return <Navigate to={eventListPath({ category: filter.category })} replace />

  return (
    <Layout activeCategory={activeCategory} query={query} onCategoryChange={changeCategory} onSearch={(q) => navigate(eventListPath({ query: q }))}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/su-kien" element={<EventListPage />} />
        <Route path="/su-kien/:slug" element={<EventPage />} />
        <Route path="/su-kien/:slug/dat-ve" element={<BookingPage />} />
        <Route path="/su-kien/:slug/ban-lai" element={<EventResalePage />} />
        <Route path="/ve-cua-toi" element={<MyTicketsPage />} />
        <Route path="/ve-cua-toi/:orderId" element={<OrderDetailPage />} />
        <Route path="/ve-cua-toi/:orderId/in-ve" element={<PrintTicketsPage />} />
        <Route path="/ve-ban-lai" element={<ResaleMarketPage />} />
        <Route path="/ban-lai-ve" element={<SellerResalePage />} />
        <Route path="/ban-lai-ve/rut-tien" element={<ResaleWithdrawPage />} />
        <Route path="/ban-lai-ve/tai-khoan" element={<ResalePayoutPage />} />
        <Route path="/tai-khoan" element={<ProfilePage />} />
        <Route path="/da-luu" element={<SavedPage />} />
        <Route path="/ban-to-chuc/ho-so/:id" element={<OrganizerProfilePage />} />
        <Route path="/thanh-pho/dl" element={<Navigate to="/thanh-pho/khac" replace />} /> {/* Đà Lạt đã gộp vào Nơi khác, giữ liên kết cũ */}
        <Route path="/thanh-pho/:cityId" element={<CityPage />} />
        <Route path="/ban-tin" element={<BlogListPage />} />
        <Route path="/ban-tin/:id" element={<BlogPostPage />} />
        {Object.entries(POLICIES).map(([id, doc]) => (
          <Route key={id} path={doc.path} element={<PolicyPage id={id} />} />
        ))}
        <Route path="/nguon-anh" element={<ImageCreditsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  )
}

/** Trang xem thử dữ liệu mẫu: chỉ khi chạy 
pm run dev (hằng số được thay lúc build nên nhánh này bị loại khỏi bản chạy thật) */
const DevPreview = import.meta.env.DEV ? lazy(() => import('@/dev/DevPreview')) : null

/** Toàn bộ đường dẫn của ứng dụng */
export default function AppRoutes() {
  return (
    <Routes>
      {/* Bảng điều khiển: khung riêng, không dùng Header/Footer */}
      <Route path="/ban-to-chuc" element={<OrganizerDashboard />} />
      <Route path="/ban-to-chuc/soat-ve" element={<GatePage />} />
      <Route path="/quan-tri" element={<AdminDashboard />} />
      {/* Các bước đặt vé có đồng hồ giữ chỗ: khung tập trung, không Header/Footer */}
      <Route path="/dat-ve/:orderId/cau-hoi" element={<CheckoutLayout><QuestionPage /></CheckoutLayout>} />
      <Route path="/dat-ve/:orderId/thanh-toan" element={<CheckoutLayout><PaymentPage /></CheckoutLayout>} />
      <Route path="/dat-ve/:orderId/thanh-toan/qr" element={<CheckoutLayout><QrPayPage /></CheckoutLayout>} />
      {DevPreview && (
        <Route
          path="/__dev/:name"
          element={
            <Suspense fallback={null}>
              <DevPreview />
            </Suspense>
          }
        />
      )}
      <Route path="*" element={<PublicSite />} />
    </Routes>
  )
}
