import { Suspense, lazy, useEffect, useState } from 'react'
import { Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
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
import NotFoundPage from '@/pages/NotFound/NotFoundPage'
import OrganizerDashboard from '@/pages/Organizer/OrganizerDashboard'
import GatePage from '@/pages/Organizer/gate/GatePage'
import ImageCreditsPage from '@/pages/Policy/ImageCreditsPage'
import PolicyPage from '@/pages/Policy/PolicyPage'
import EventResalePage from '@/pages/Resale/EventResalePage'
import ResaleWithdrawPage from '@/pages/Resale/ResaleWithdrawPage'
import SellerResalePage from '@/pages/Resale/SellerResalePage'
import SavedPage from '@/pages/Saved/SavedPage'

/** Trang dành cho khách mua vé: có Header + Footer */
function PublicSite() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Bộ lọc dùng chung: danh mục (chọn ở header) và từ khoá tìm kiếm
  const [category, setCategory] = useState(null)
  const [query, setQuery] = useState('')

  const goHome = () => pathname !== '/' && navigate('/')
  // Bấm danh mục (kể cả "Tất cả") ở bất kỳ trang nào → về trang chủ với bộ lọc tương ứng
  const changeCategory = (id) => {
    setCategory(id)
    setQuery('')
    goHome()
    window.scrollTo({ top: 0 })
  }
  const search = (q) => {
    setQuery(q)
    setCategory(null)
    goHome()
  }
  // Liên kết từ thanh đường dẫn (breadcrumb) và nút "Xem tất cả": /?danh-muc=nhac-song → mở trang chủ đã lọc theo danh mục
  const [params, setParams] = useSearchParams()
  const linkedCategory = pathname === '/' ? params.get('danh-muc') : null
  useEffect(() => {
    if (!linkedCategory) return
    setCategory(linkedCategory)
    setQuery('')
    setParams({}, { replace: true })
    window.scrollTo({ top: 0, behavior: 'instant' }) // bấm từ giữa trang chủ: kết quả lọc phải hiện từ đầu
  }, [linkedCategory, setParams])

  const clearFilter = () => {
    setCategory(null)
    setQuery('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <Layout activeCategory={category} onCategoryChange={changeCategory} onSearch={search}>
      <Routes>
        <Route path="/" element={<HomePage category={category} query={query} onClearFilter={clearFilter} />} />
        <Route path="/su-kien/:slug" element={<EventPage />} />
        <Route path="/su-kien/:slug/dat-ve" element={<BookingPage />} />
        <Route path="/su-kien/:slug/ban-lai" element={<EventResalePage />} />
        <Route path="/ve-cua-toi" element={<MyTicketsPage />} />
        <Route path="/ban-lai-ve" element={<SellerResalePage />} />
        <Route path="/ban-lai-ve/rut-tien" element={<ResaleWithdrawPage />} />
        <Route path="/tai-khoan" element={<ProfilePage />} />
        <Route path="/da-luu" element={<SavedPage />} />
        <Route path="/ban-to-chuc/ho-so/:id" element={<OrganizerProfilePage />} />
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
