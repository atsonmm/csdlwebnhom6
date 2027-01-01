import { useEffect, useState } from 'react'
import { ArrowLeft, Loader2, Printer, ReceiptText } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import LoginGate from '@/components/auth/LoginGate'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import { Stamp } from '@/components/common/widgets'
import AccountLayout from '@/components/layout/AccountLayout'
import { PAYMENT_METHOD_LABEL } from '@/constants/rules'
import { useAuth } from '@/context/AuthProvider'
import { useOrders } from '@/context/OrdersProvider'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatEventDate, slugPath } from '@/utils/eventFormat'
import { formatVND } from '@/utils/format'
import { orderStatus } from '@/utils/status'

const pad = (n) => String(n).padStart(2, '0')
/** "05:12, Thứ bảy, 7 tháng 11, 2026" theo giờ máy người xem */
const fullTime = (iso) => {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}, ${formatEventDate(d)}`
}

/** Một khối thông tin: tiêu đề + các dòng [nhãn, giá trị]; dòng không có giá trị thì bỏ */
function Info({ title, rows }) {
  return (
    <section>
      <h2 className="font-display text-xl font-medium">{title}</h2>
      <dl className="mt-3 space-y-2 text-sm">
        {rows.filter(([, v]) => v).map(([label, v]) => (
          <div key={label} className="grid grid-cols-[130px_minmax(0,1fr)] gap-3">
            <dt className="text-muted">{label}</dt>
            <dd className="break-words font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Bảng loại vé: số lượng, đơn giá, thành tiền */
function Lines({ order }) {
  const { t } = useTranslation()
  const seatsOf = (tierId) => order.tickets.filter((k) => k.tierId === tierId && k.seat).map((k) => k.seat).join(', ')
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-xs text-muted">
          <tr>
            <th scope="col" className="py-2 pr-3 font-semibold">{t('Hạng vé')}</th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">{t('Số lượng')}</th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">{t('Đơn giá')}</th>
            <th scope="col" className="py-2 pl-3 text-right font-semibold">{t('Thành tiền')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {order.items.map((i) => (
            <tr key={i.tierId} className="align-top">
              <td className="py-3 pr-3 font-semibold">
                {i.name}
                {seatsOf(i.tierId) && <span className="block text-xs font-normal text-muted">{t('Ghế')}: {seatsOf(i.tierId)}</span>}
              </td>
              <td className="px-3 py-3 text-right tabular-nums">{i.qty}</td>
              <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{formatVND(i.price)}</td>
              <td className="whitespace-nowrap py-3 pl-3 text-right font-semibold tabular-nums">{formatVND(i.price * i.qty)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Tạm tính, giảm giá, tổng tiền, tiền đã hoàn */
function Totals({ order }) {
  const { t } = useTranslation()
  return (
    <dl className="ml-auto max-w-sm space-y-2 border-t border-line pt-4 text-sm tabular-nums">
      <div className="flex justify-between gap-4">
        <dt className="text-muted">{t('Tạm tính')}</dt>
        <dd>{formatVND(order.subtotal)}</dd>
      </div>
      {order.discount > 0 && (
        <div className="flex justify-between gap-4 text-ok">
          <dt>{t('Giảm giá')}{order.coupon && ` (${order.coupon})`}</dt>
          <dd>−{formatVND(order.discount)}</dd>
        </div>
      )}
      <div className="flex items-baseline justify-between gap-4 text-base font-semibold">
        <dt>{t('Tổng tiền')}</dt>
        <dd>{formatVND(order.total)}</dd>
      </div>
      {order.status === 'refunded' && (
        <div className="flex justify-between gap-4 font-semibold text-danger">
          <dt>{t('Đã hoàn')}</dt>
          <dd>{formatVND(order.refundAmount ?? order.total)}</dd>
        </div>
      )}
    </dl>
  )
}

/** Nội dung đơn. data-print-area: khi in chỉ còn khối này (xem styles/index.css) */
function Invoice({ order }) {
  const { t } = useTranslation()
  const st = orderStatus(order.status)
  return (
    <article data-print-area className="space-y-7 rounded-sm border border-line bg-surface p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="hidden font-display text-2xl font-medium print:block">TicketNow</p>
          <p className="text-sm text-muted">{t('Mã đơn')} <b className="text-ink">{order.id}</b></p>
        </div>
        <Stamp tone={st.tone}>{t(st.label)}</Stamp>
      </div>
      <div className="grid gap-7 md:grid-cols-2">
        <Info
          title={t('Sự kiện')}
          rows={[
            [t('Tên sự kiện'), <Link key="ev" to={slugPath(order.slug)} className="hover:text-accent hover:underline">{order.title}</Link>],
            [t('Ngày giờ'), `${order.startTime} – ${order.endTime}, ${formatEventDate(new Date(order.start))}`],
            [t('Địa điểm'), [order.venue, order.address].filter(Boolean).join(', ')],
          ]}
        />
        <Info
          title={t('Người mua')}
          rows={[
            [t('Họ và tên'), order.buyer.name],
            ['Email', order.buyer.email],
            [t('Số điện thoại'), order.buyer.phone],
          ]}
        />
        <Info
          title={t('Thanh toán')}
          rows={[
            [t('Đặt lúc'), fullTime(order.createdAt)],
            [t('Hình thức'), t(PAYMENT_METHOD_LABEL[order.method])],
            [t('Loại đơn'), order.kind === 'resale' && t('Mua lại từ khách khác')],
            [t('Hoàn tiền lúc'), order.refundedAt && fullTime(order.refundedAt)],
            [t('Lý do huỷ'), order.status !== 'paid' && order.cancelReason],
          ]}
        />
      </div>
      <Lines order={order} />
      <Totals order={order} />
      <p className="border-t border-line pt-4 text-xs text-muted">
        {t('Đây là hoá đơn bán hàng để tra cứu, không phải hoá đơn giá trị gia tăng (VAT).')}{' '}
        <Link to="/phuong-thuc-thanh-toan" className="font-semibold text-accent underline underline-offset-4 print:hidden">{t('Cách yêu cầu hoá đơn VAT')}</Link>
      </p>
    </article>
  )
}

/** Trang /ve-cua-toi/:orderId — chi tiết một đơn của tài khoản đang đăng nhập, in được */
export default function OrderDetailPage() {
  const { t } = useTranslation()
  const { orderId } = useParams()
  const { user, ready } = useAuth()
  const { orders, failed, reload } = useOrders()
  const title = t('Đơn hàng {{id}}', { id: orderId })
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
        {order && <Button variant="light" onClick={() => window.print()}><Printer aria-hidden className="size-4" /> {t('In hoá đơn')}</Button>}
      </div>
      {order ? (
        <Invoice order={order} />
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
