import { Link } from 'react-router-dom'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Menu, Search, X } from 'lucide-react'
import { mainNav } from '@/constants/navigation'
import { useAuth } from '@/context/AuthProvider'
import { useScrolled } from '@/hooks'
import { cn } from '@/utils/utils'
import AuthButton from '@/components/auth/AuthButton'
import Container from '@/components/common/Container'
import IconButton from '@/components/common/IconButton'
import Logo from '@/components/common/Logo'
import PendingDot from '../PendingDot'
import CategoryBar from './CategoryBar'
import LanguageSwitcher from './LanguageSwitcher'
import MobileMenu from './MobileMenu'
import NotificationBell from './NotificationBell'
import SearchBar from './SearchBar'

/**
 * Header sticky gồm 2 hàng:
 *  1. Logo · Tìm kiếm · Bán lại vé / Tạo sự kiện / Vé của tôi · VI ▾ · Đăng nhập
 *  2. Danh mục (chữ, gạch chân mục đang chọn)
 *
 * Breakpoints:
 *  - < md : Logo + nút tìm kiếm + hamburger; ô tìm kiếm mở thành hàng riêng
 *  - md   : thêm ô tìm kiếm inline + Đăng nhập; nav vẫn trong drawer
 *  - ≥ lg : đầy đủ như thiết kế
 */
export default function Header({ lang, onLangChange, activeCategory, query, onCategoryChange, onSearch }) {
  const { t } = useTranslation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const scrolled = useScrolled(8)
  const { user } = useAuth()
  // Tài khoản quản trị thấy thêm lối vào khu quản trị
  const navItems = user?.role === 'admin' ? [...mainNav, { label: 'Quản trị', href: '/quan-tri' }] : mainNav

  const closeMenu = useCallback(() => setMenuOpen(false), [])

  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-40 border-b border-line bg-bg/95 backdrop-blur-md transition-shadow duration-300',
          scrolled && 'shadow-[0_1px_0_0_rgb(23_32_27/0.06)]',
        )}
      >
        <Container>
          {/* Hàng 1 */}
          <div className="flex h-16 items-center gap-3 md:h-[76px] md:gap-4 lg:gap-6">
            <Logo />

            <SearchBar className="hidden flex-1 md:block lg:max-w-[480px]" value={query} onSubmit={onSearch} />

            <div className="ml-auto flex items-center gap-2 lg:gap-3">
              <nav aria-label={t('Điều hướng chính')} className="hidden lg:block">
                <ul className="flex items-center gap-5 xl:gap-6">
                  {navItems.map((item) => (
                    <li key={item.href}>
                      <Link
                        to={item.href}
                        className={cn(
                          'relative py-1 text-sm font-semibold transition-colors hover:text-accent',
                          'after:absolute after:-bottom-0.5 after:left-0 after:h-0.5 after:w-full after:origin-left after:scale-x-0',
                          'after:bg-accent after:transition-transform after:duration-200 hover:after:scale-x-100',
                        )}
                      >
                        {t(item.label)}
                        {item.href === '/ve-cua-toi' && <PendingDot className="absolute -right-2.5 top-0.5" />}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>

              <IconButton
                label={mobileSearchOpen ? t('Đóng tìm kiếm') : t('Tìm kiếm')}
                aria-expanded={mobileSearchOpen}
                onClick={() => setMobileSearchOpen((o) => !o)}
                className="md:hidden"
              >
                {mobileSearchOpen ? <X className="size-5" /> : <Search className="size-5" strokeWidth={2.25} />}
              </IconButton>

              <LanguageSwitcher value={lang} onChange={onLangChange} className="hidden sm:block" />

              <NotificationBell />

              <div className="hidden md:block">
                <AuthButton />
              </div>

              <IconButton
                label={t('Mở menu')}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
                className="relative lg:hidden"
              >
                <Menu className="size-5" strokeWidth={2.25} />
                <PendingDot className="absolute right-1 top-1" />
              </IconButton>
            </div>
          </div>

          {/* Ô tìm kiếm mobile */}
          {mobileSearchOpen && (
            <div className="animate-pop pb-3 md:hidden">
              <SearchBar
                autoFocus
                onPick={() => setMobileSearchOpen(false)}
                value={query}
                onSubmit={(q) => {
                  onSearch?.(q)
                  setMobileSearchOpen(false)
                }}
              />
            </div>
          )}

          {/* Hàng 2 */}
          <CategoryBar active={activeCategory} onChange={onCategoryChange} />
        </Container>
      </header>

      <MobileMenu
        open={menuOpen}
        onClose={closeMenu}
        lang={lang}
        onLangChange={onLangChange}
        activeCategory={activeCategory}
        query={query}
        onCategoryChange={onCategoryChange}
        onSearch={onSearch}
      />
    </>
  )
}
