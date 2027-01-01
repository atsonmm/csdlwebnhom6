import { useTranslation } from 'react-i18next'
import { PendingHoldsProvider } from '@/context/PendingHoldsProvider'
import ChatWidget from '../common/ChatWidget'
import Footer from './Footer'
import Header from './header/Header'

/**
 * Khung trang: skip-link · Header sticky · <main> · Footer.
 * Ngôn ngữ chọn ở Header; bộ lọc danh mục/tìm kiếm nằm trên địa chỉ trang (xem AppRoutes).
 */
export default function Layout({ children, activeCategory, query, onCategoryChange, onSearch }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language.toUpperCase()
  const setLang = (code) => i18n.changeLanguage(code.toLowerCase())

  return (
    <PendingHoldsProvider>
      <div className="flex min-h-dvh flex-col overflow-x-clip">
        <a
          href="#main"
          className="sr-only z-[60] rounded-sm border border-line bg-accent px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          {t('Bỏ qua đến nội dung chính')}
        </a>

        <Header
          lang={lang}
          onLangChange={setLang}
          activeCategory={activeCategory}
          query={query}
          onCategoryChange={onCategoryChange}
          onSearch={onSearch}
        />

        <main id="main" className="flex-1">
          {children}
        </main>

        <Footer />
        <ChatWidget />
      </div>
    </PendingHoldsProvider>
  )
}
