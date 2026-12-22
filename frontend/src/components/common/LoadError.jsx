import { useTranslation } from 'react-i18next'

/** Thông báo khi không tải được dữ liệu của một khu (message đã là câu tiếng Việt từ API) */
export default function LoadError({ message, className = '' }) {
  const { t } = useTranslation()
  if (!message) return null
  return (
    <p role="alert" className={`rounded-sm border border-dashed border-line px-4 py-3 text-sm text-muted ${className}`}>
      {t('Không tải được sự kiện')}: {message}
    </p>
  )
}
