import { useEffect, useState } from 'react'
import { ArrowLeft, Loader2, ReceiptText } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import LoginGate from '@/components/auth/LoginGate'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import AccountLayout from '@/components/layout/AccountLayout'
import { useAuth } from '@/context/AuthProvider'
import { useOrders } from '@/context/OrdersProvider'
import { usePageTitle } from '@/hooks/usePageTitle'

/**
 * Khung trang xem MỘT đơn (/ve-cua-toi/:orderId/...): lo đăng nhập, đang tải, lỗi mạng, không tìm thấy.
 * children(order) = nội dung, action(order) = nút bên phải.
 */
export default function OrderGate({ title, action, children }) {
  const { t } = useTranslation()
  const { orderId } = useParams()
  const { user, ready } = useAuth()
  const { orders, failed, reload } = useOrders()
  usePageTitle(title)
  // Lần tải đã xong, gắn với đúng tài khoản (reload đổi theo tài khoản): chưa xong thì đừng báo "không tìm thấy"
  const [loaded, setLoaded] = useState(null)
  useEffect(() => {
    let alive = true
    reload().then(() => alive && setLoaded(() => reload))
    return () => {
      alive = false
    }
  }, [reload])

  if (!ready) {
    return (
      <Container className="grid place-items-center py-20">
        <Loader2 className="size-8 animate-spin text-muted" />
      </Container>
    )
  }
  if (!user) {
    return (
      <Container className="py-12">
        <LoginGate title={t('Đăng nhập để xem đơn hàng')} desc={t('Chỉ tài khoản đã đặt mới xem được đơn này.')} />
      </Container>
    )
  }

  const order = orders.find((o) => o.id === orderId)
  return (
    <AccountLayout title={title}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link to="/ve-cua-toi" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
          <ArrowLeft aria-hidden className="size-4" /> {t('Vé của tôi')}
        </Link>
        {order && action?.(order)}
      </div>
      {order ? (
        children(order)
      ) : loaded !== reload ? (
        <div className="grid place-items-center py-16">
          <Loader2 className="size-8 animate-spin text-muted" />
        </div>
      ) : failed ? (
        <div role="alert" className="rounded-sm border border-danger bg-danger/10 p-8 text-center">
          <p className="font-semibold text-danger">{t('Không tải được đơn hàng')}</p>
          <Button variant="light" className="mt-4" onClick={reload}>{t('Thử lại')}</Button>
        </div>
      ) : (
        <div className="rounded-sm border border-dashed border-line bg-surface/60 p-10 text-center">
          <ReceiptText aria-hidden className="mx-auto size-10 text-muted" />
          <p className="mt-3 font-display text-2xl font-medium">{t('Không tìm thấy đơn hàng')}</p>
          <p className="mt-1 text-sm text-muted">{t('Đơn không tồn tại hoặc thuộc tài khoản khác.')}</p>
        </div>
      )}
    </AccountLayout>
  )
}
