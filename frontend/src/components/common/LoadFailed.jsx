import { useTranslation } from 'react-i18next'
import Button from './Button'
import Container from './Container'

/** Cả trang không tải được vì mạng / máy chủ lỗi (khác với 404: nội dung không tồn tại) — có nút tải lại */
export default function LoadFailed({ title, onRetry }) {
  const { t } = useTranslation()
  return (
    <Container className="py-16">
      <div role="alert" className="mx-auto max-w-lg rounded-sm border border-line bg-surface p-8 text-center">
        <h1 className="font-display text-3xl font-medium tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted">{t('Kết nối mạng hoặc máy chủ đang gặp trục trặc. Bạn thử lại nhé.')}</p>
        <Button variant="accent" className="mt-5" onClick={onRetry}>
          {t('Thử lại')}
        </Button>
      </div>
    </Container>
  )
}
