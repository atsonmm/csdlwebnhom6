import { CheckCircle2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { SpamHint } from '@/components/auth/MailNotice'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import { usePageTitle } from '@/hooks/usePageTitle'
import { Steps } from './BookingParts'
import ETicket from './ETicket'

/** Màn hình "Đặt vé thành công!" (bước Hoàn tất): dùng chung cho trang Thanh toán và trang QR */
export default function OrderDone({ order }) {
  const { t } = useTranslation()
  usePageTitle(t('Đặt vé thành công!'))
  return (
    <Container className="py-6 md:py-10">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="mx-auto max-w-xl">
          <Steps step={4} />
        </div>
        <div className="text-center">
          <CheckCircle2 className="mx-auto size-16 animate-pop text-ok" />
          <h1 className="mt-3 font-display text-3xl font-medium tracking-tight sm:text-4xl">{t('Đặt vé thành công!')}</h1>
          <p className="mt-2 text-sm text-muted">
            {order.tickets.length} {t('vé, mỗi vé một mã check-in riêng, đã được gửi tới')} <b className="text-ink">{order.buyer.email}</b>{t('. Bạn cũng có thể xem lại trong “Vé của tôi”.')}
          </p>
          <SpamHint className="mt-1" />
        </div>
        <ETicket order={order} />
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <Button as={Link} to="/ve-cua-toi" variant="accent" size="lg">{t('Xem vé của tôi')}</Button>
          <Button as={Link} to="/" variant="light" size="lg">{t('Về trang chủ')}</Button>
        </div>
      </div>
    </Container>
  )
}
