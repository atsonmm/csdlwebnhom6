import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import { usePageTitle } from '@/hooks/usePageTitle'

export default function NotFoundPage() {
  const { t } = useTranslation()
  usePageTitle(t('Vé này không tồn tại'))
  return (
    <Container className="py-16">
      <div className="mx-auto flex max-w-lg rounded-sm border border-line bg-surface">
        <div className="flex-1 p-8">
          <p className="text-[11px] font-semibold tracking-[0.1em] text-accent uppercase">{t('LỖI 404')}</p>
          <h1 className="mt-2 font-display text-3xl font-medium tracking-tight">{t('Vé này không tồn tại')}</h1>
          <p className="mt-2 text-sm text-muted">{t('Có thể sự kiện đã kết thúc hoặc đường dẫn bị sai.')}</p>
          <Button as={Link} to="/" variant="accent" className="mt-5">
            {t('Về trang chủ')}
          </Button>
        </div>
        <div className="relative grid w-24 place-items-center border-l border-dashed border-line">
          <span aria-hidden className="absolute -left-[14px] -top-[14px] size-6 rounded-full border border-line bg-bg" />
          <span aria-hidden className="absolute -bottom-[14px] -left-[14px] size-6 rounded-full border border-line bg-bg" />
          <span aria-hidden className="font-display text-4xl font-medium text-muted">404</span>
        </div>
      </div>
    </Container>
  )
}
