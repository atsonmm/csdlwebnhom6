import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/utils'
import Button from './Button'

/** Khung báo danh sách sự kiện không tải được (mạng / máy chủ lỗi), có nút tải lại. Cả trang lỗi thì dùng LoadFailed */
export default function LoadError({ onRetry, className }) {
  const { t } = useTranslation()
  return (
    <div role="alert" className={cn('w-full border border-dashed border-line bg-surface p-8 text-center', className)}>
      <p className="font-display text-2xl font-medium">{t('Không tải được sự kiện')}</p>
      <p className="mt-1 text-sm text-muted">{t('Kết nối mạng hoặc máy chủ đang gặp trục trặc. Bạn thử lại nhé.')}</p>
      <Button variant="accent" className="mt-4" onClick={onRetry}>
        {t('Thử lại')}
      </Button>
    </div>
  )
}
