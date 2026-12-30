import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Container from '@/components/common/Container'
import CREDITS from '@/constants/imageCredits.json'
import { slugPath } from '@/utils/eventFormat'
import { usePageTitle } from '@/hooks/usePageTitle'

/** Nguồn ảnh minh hoạ: giấy phép CC BY / CC BY-SA bắt buộc ghi tác giả, giấy phép và việc đã chỉnh sửa */
export default function ImageCreditsPage() {
  const { t } = useTranslation()
  usePageTitle(t('Nguồn ảnh'))
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  return (
    <Container className="py-10 md:py-14">
      <h1 className="font-display text-3xl font-medium md:text-4xl">{t('Nguồn ảnh')}</h1>
      <p className="mt-3 max-w-3xl text-sm text-ink-2">
        {t('Ảnh minh hoạ dùng theo giấy phép cho phép sử dụng lại, đã cắt và thu nhỏ. Người và chương trình trong ảnh không liên quan tới sự kiện được minh hoạ.')}
      </p>
      <ul className="mt-6 divide-y divide-line border-y border-line">
        {CREDITS.map((c) => (
          <li key={c.slug} className="grid gap-1 py-3 text-sm md:grid-cols-[260px_1fr] md:gap-6">
            <Link to={slugPath(c.slug)} className="font-semibold hover:text-accent">{c.event}</Link>
            <p className="min-w-0 break-words text-muted">
              <a href={c.source} target="_blank" rel="noreferrer" className="text-ink underline underline-offset-4 hover:text-accent">{c.title}</a>
              {' · '}{c.author}{' · '}
              {c.licenseUrl ? <a href={c.licenseUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-accent">{c.license}</a> : c.license}
            </p>
          </li>
        ))}
      </ul>
    </Container>
  )
}
