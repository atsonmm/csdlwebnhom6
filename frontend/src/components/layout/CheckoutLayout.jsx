import { Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import AuthButton from '@/components/auth/AuthButton'
import { useAuth } from '@/context/AuthProvider'
import Container from '@/components/common/Container'
import Logo from '@/components/common/Logo'
import LanguageSwitcher from './header/LanguageSwitcher'

/**
 * Khung TẬP TRUNG cho các bước đặt vé có đồng hồ giữ chỗ (Bảng câu hỏi, Thanh toán):
 * logo TicketNow (bấm về trang chủ thẳng, không hỏi; chỉ nút Quay lại của trình duyệt mới hỏi "Hủy đơn hàng?"), nhãn "Thanh toán bảo mật", tài khoản đang đăng nhập và đổi ngôn ngữ.
 * Không có tìm kiếm, thanh danh mục, menu hay chân trang.
 */
export default function CheckoutLayout({ children }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language.toUpperCase()
  const { user } = useAuth()
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-bg">
      <a
        href="#main"
        className="sr-only z-[60] rounded-sm border border-line bg-accent px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('Bỏ qua đến nội dung chính')}
      </a>
      <header data-leave-free className="border-b border-line bg-surface">
        <Container className="flex h-14 items-center justify-between gap-4">
          <Logo href="/" className="font-semibold" />
          <div className="flex items-center gap-3">
            <p className="hidden items-center gap-1.5 text-xs font-semibold text-muted sm:flex">
              <Lock aria-hidden className="size-3.5" /> {t('Thanh toán bảo mật')}
            </p>
            {/* Tài khoản: trên điện thoại chỉ hiện ảnh đại diện để đủ chỗ (menu tài khoản đi thẳng, không hỏi) */}
            {user && <AuthButton className="[&>button>span.truncate]:hidden sm:[&>button>span.truncate]:inline" />}
            <LanguageSwitcher value={lang} onChange={(code) => i18n.changeLanguage(code.toLowerCase())} />
          </div>
        </Container>
      </header>
      <main id="main" className="flex-1">
        {children}
      </main>
    </div>
  )
}