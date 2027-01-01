import { useTranslation } from 'react-i18next'
import { usePendingHolds } from '@/context/PendingHoldsProvider'
import { cn } from '@/utils/utils'

/** Chấm đỏ nhỏ: đang có đơn giữ chỗ chờ thanh toán; không có đơn thì không hiện gì */
export default function PendingDot({ className }) {
  const { t } = useTranslation()
  const { holds } = usePendingHolds()
  if (!holds.length) return null
  return (
    <span className={cn('inline-block size-2 shrink-0 rounded-full bg-danger', className)}>
      <span className="sr-only">{t('Có đơn chờ thanh toán')}</span>
    </span>
  )
}
