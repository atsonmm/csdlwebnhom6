import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { cn } from '@/utils/utils'
import Container from './Container'

/**
 * Tiêu đề section serif lớn + link "Xem tất cả →" gạch chân. (`marker` giữ lại để nơi gọi cũ không lỗi nhưng không còn hiển thị.)
 */
export function SectionHeading({ title, href, linkLabel = 'Xem tất cả →', action, className }) {
  const { t } = useTranslation()
  return (
    <div className={cn('mb-6 flex items-end justify-between gap-4 md:mb-8', className)}>
      <h2 className="font-display text-3xl font-medium leading-tight tracking-tight md:text-[44px]">{t(title)}</h2>
      {action}
      {href && (
        <Link
          to={href}
          className="inline-flex min-h-11 shrink-0 items-center text-xs font-semibold underline decoration-ink underline-offset-4 transition-colors hover:text-accent hover:decoration-accent md:min-h-0 md:text-sm"
        >
          {t(linkLabel)}
        </Link>
      )}
    </div>
  )
}
/**
 * Khung section chuẩn: khoảng cách dọc + Container + heading tuỳ chọn.
 * <Section id="nhac-song" title="Nhạc sống" href="/su-kien?danh-muc=nhac-song">…</Section>
 */
export default function Section({ id, title, href, action, className, containerClassName, children }) {
  return (
    <section id={id} className={cn('py-10 md:py-16', className)}>
      <Container className={containerClassName}>
        {title && <SectionHeading title={title} href={href} action={action} />}
        {children}
      </Container>
    </section>
  )
}
