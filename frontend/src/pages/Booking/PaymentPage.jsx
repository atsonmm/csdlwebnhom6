import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import LoginGate from '@/components/auth/LoginGate'
import CheckoutFrame from '@/components/booking/CheckoutFrame'
import EventTermsDialog from '@/components/booking/EventTermsDialog'
import OrderDone from '@/components/booking/OrderDone'
import PaymentStep from '@/components/booking/PaymentStep'
import { CardPayment, QrPayment } from '@/components/booking/PaymentGateway'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import { useToast } from '@/components/common/Toast'
import { useAuth } from '@/context/AuthProvider'
import { useOrders } from '@/context/OrdersProvider'
import { POLICIES } from '@/constants/policies'
import { useCheckout } from '@/hooks/useCheckout'
import { useCoupon } from '@/hooks/useCoupon'
import { api } from '@/services/api'
import { confirmOrder, getQuestions, startPayment } from '@/services/checkout'
import { DEFAULT_TERMS } from '@/pages/Organizer/create/questions'
import { TERMS_QUESTION } from './buyerFields'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '@/hooks/usePageTitle'

/** Bước Thanh toán: /dat-ve/:orderId/thanh-toan — mã giảm giá + phương thức; xác nhận đơn đang giữ chỗ → vé điện tử */
export default function PaymentPage() {
  const { t } = useTranslation()
  usePageTitle(t('Thanh toán'))
  const { orderId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { user, ready } = useAuth()
  const { addOrder } = useOrders()
  const [order, setOrder] = useState(null) // đơn đã thanh toán (có vé)
  const [method, setMethod] = useState('qr')
  const [paying, setPaying] = useState(false)
  const [resaleOk, setResaleOk] = useState(false) // đơn mua lại: đã hiểu mã QR cũ của người bán bị huỷ, không đổi trả
  const [agreed, setAgreed] = useState(false) // đã tích đồng ý Điều khoản / Chính sách đổi trả (dưới tổng tiền)
  const [eventTerms, setEventTerms] = useState(null) // { terms, question } điều khoản riêng của sự kiện (nếu có)
  const [reading, setReading] = useState(false) // đang mở bảng đọc điều khoản của sự kiện
  const [stage, setStage] = useState(null) // null = chọn phương thức; 'qr' | 'wallet' | 'card' = trang thanh toán của phương thức đó
  // paying: đang chờ máy chủ trả lời thanh toán → KHÔNG canh giờ / nhả đơn (đồng hồ máy khách luôn về 0 sớm hơn máy chủ một
  // khoảng bằng độ trễ mạng; nhả lúc này có thể làm mất đơn vừa trả hoặc báo "hết giờ" sai)
  const questionsPath = `/dat-ve/${orderId}/cau-hoi`
  const co = useCheckout(orderId, { done: paying || Boolean(order), backTo: questionsPath })
  const cp = useCoupon(co.hold?.subtotal ?? 0, co.hold?.coupon)
  // Vào thẳng URL này khi chưa qua bước Bảng câu hỏi (chưa có người nhận vé): về bước câu hỏi, trang này không có ô người mua
  const missingBuyer = co.status === 'ready' && co.hold && !co.hold.buyer && !order
  useEffect(() => {
    if (missingBuyer) navigate(questionsPath, { replace: true })
  }, [missingBuyer, navigate, questionsPath])

  const slug = co.hold?.slug
  useEffect(() => {
    if (!slug) return undefined
    let alive = true
    Promise.all([
      api(`/events/${encodeURIComponent(slug)}`).then((d) => d.terms, () => null),
      getQuestions(slug).then((qs) => qs.find((q) => q.id === TERMS_QUESTION), () => null),
    ]).then(([terms, q]) => {
      const question = q && (q.help || q.label !== DEFAULT_TERMS.label) ? q : null // chỉ hiện khi ban tổ chức viết lại câu này
      if (alive && (terms || question)) setEventTerms({ terms, question })
    })
    return () => {
      alive = false
    }
  }, [slug])

  const finish = (paid) => {
    addOrder(paid)
    setOrder(paid)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    toast(t('Thanh toán thành công! 🎉'))
  }

  if (!ready) return <Container className="py-20 text-center text-sm text-muted">{t('Đang tải…')}</Container>
  if (!user) return <Container className="py-10"><LoginGate title={t('Đăng nhập để thanh toán')} desc={t('Đơn giữ chỗ gắn với tài khoản của bạn.')} /></Container>

  const isResale = co.hold?.kind === 'resale'
  const coupon = !isResale && cp.discount ? cp.coupon.code : ''
  const total = co.hold ? co.hold.subtotal - (isResale ? 0 : cp.discount) : 0
  const failed = (err) => {
    toast(err.message)
    if (err.status === 400 && /trả lời/i.test(err.message)) navigate(questionsPath) // vào thẳng URL, chưa trả lời
    else if (err.status === 409 || err.status === 410) navigate(co.pickPath, { replace: true }) // hết giờ / hết vé
  }
  /** Nút "Thanh Toán": chuyển khoản thật → trang QR riêng, mô phỏng → khung của phương thức; chỉ xác nhận đơn sau khi khách xác nhận đã trả / tiền về */
  const next = async () => {
    if (co.hold.payment) {
      if (total === 0) return pay() // vé miễn phí / mã giảm hết tiền: không có gì để chuyển
      setPaying(true)
      try {
        await startPayment(orderId, coupon) // chốt mã giảm giá vào đơn; trang QR đọc lại từ đơn nên tải lại trang vẫn đúng tiền
        navigate(`/dat-ve/${orderId}/thanh-toan/qr`)
      } catch (err) {
        failed(err)
      } finally {
        setPaying(false)
      }
      return undefined
    }
    setStage(method)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const pay = async () => {
    setPaying(true)
    try {
      // Người mua + câu trả lời đã lưu ở bước trước; ở đây chỉ gửi phương thức + mã giảm giá (máy chủ tính lại tiền)
      finish(await confirmOrder(orderId, { method, coupon }))
    } catch (err) {
      failed(err)
    } finally {
      setPaying(false)
    }
  }

  if (order) return <OrderDone order={order} />

  return (
    <>
    <CheckoutFrame
      co={co}
      step={3}
      discount={isResale ? 0 : cp.discount}
      total={total}
      action={
        <div className="space-y-3">
          {/* Điều kiện, điều khoản: phải tích mới thanh toán được (dưới phần tổng tiền, như Ticketbox) */}
          {!stage && <label className="flex cursor-pointer items-start gap-2 text-xs text-muted">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-ok" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>
              {t('Bằng việc tiến hành đặt mua, bạn đã đồng ý với')}{' '}
              <a href={POLICIES.terms.path} target="_blank" rel="noreferrer" className="font-semibold text-accent underline">{t('Điều khoản sử dụng')}</a>
              {' '}{t('và')}{' '}
              <a href={POLICIES.refund.path} target="_blank" rel="noreferrer" className="font-semibold text-accent underline">{t('Chính sách đổi trả vé')}</a>
              {' '}{t('của nền tảng TicketNow')}
              {eventTerms && (
                <>
                  {' '}{t('và')}{' '}
                  <button type="button" onClick={() => setReading(true)} className="font-semibold text-accent underline">{t('Điều khoản của sự kiện')}</button>
                </>
              )}
            </span>
          </label>}
          {isResale && !stage && (
            <label className="flex cursor-pointer items-start gap-2 text-xs text-muted">
              <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-ok" checked={resaleOk} onChange={(e) => setResaleOk(e.target.checked)} />
              <span>{t('Tôi hiểu đây là vé bán lại từ người dùng: mã QR cũ của người bán bị huỷ, vé không đổi trả.')}</span>
            </label>
          )}
          {stage ? (
            <p className="rounded-sm border border-dashed border-line bg-bg p-3 text-center text-xs text-muted">
              {stage === 'card' ? t('Điền thông tin thẻ và xác nhận để nhận vé.') : t('Chuyển khoản xong, bấm “Tôi đã chuyển khoản” để nhận vé.')}
            </p>
          ) : (
            <Button
              variant="accent"
              size="lg"
              className="w-full"
              disabled={paying || !agreed || (isResale && !resaleOk)}
              onClick={next}
            >
              {t('Thanh Toán')}
            </Button>
          )}
          {!stage && !paying && (!agreed || (isResale && !resaleOk)) && <p className="text-center text-xs text-muted">{t('Tích ô đồng ý ở trên để thanh toán.')}</p>}
          {/* Điền lại bảng câu hỏi được; KHÔNG có lối quay lại bước chọn vé */}
          <button type="button" onClick={() => navigate(questionsPath)} disabled={paying} className="flex min-h-11 w-full items-center justify-center gap-1.5 text-sm font-semibold text-muted hover:text-ink disabled:opacity-50">
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t('Quay lại bảng câu hỏi')}
          </button>
        </div>
      }
    >
      {stage === 'card' ? (
        <CardPayment amount={total} busy={paying} onConfirm={pay} onBack={() => setStage(null)} />
      ) : stage ? (
        <QrPayment orderId={orderId} amount={total} expiresAt={co.hold?.expiresAt} wallet={stage === 'wallet'} busy={paying} onConfirm={pay} onBack={() => setStage(null)} />
      ) : (
      <>
      <section className="mb-6 rounded-sm border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-medium">{t('Thông tin nhận vé')}</h2>
          <button type="button" onClick={() => navigate(questionsPath)} disabled={paying} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent md:min-h-0 hover:underline disabled:opacity-50">
            {t('Sửa thông tin nhận vé')}
          </button>
        </div>
        <p className="mt-3 text-sm">
          {t('Vé điện tử sẽ được hiển thị trong mục')} <b>{t('“Vé của tôi”')}</b> {t('của tài khoản')} <b>{user.email}</b>
        </p>
        {co.hold?.buyer && (
          <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[8rem_1fr]">
            <dt className="text-muted">{t('Người nhận vé')}</dt>
            <dd className="font-semibold">{co.hold.buyer.name}</dd>
            <dt className="text-muted">{t('Email nhận vé')}</dt>
            <dd className="font-semibold">{co.hold.buyer.email}</dd>
            <dt className="text-muted">{t('Số điện thoại')}</dt>
            <dd className="font-semibold">{co.hold.buyer.phone}</dd>
          </dl>
        )}
      </section>

      <PaymentStep
        hold={null}
        showBuyer={false}
        onlyQr={Boolean(co.hold?.payment)}
        method={method}
        setMethod={setMethod}
        coupon={cp.coupon}
        couponInput={cp.input}
        setCouponInput={cp.setInput}
        couponError={cp.error}
        onApplyCoupon={isResale ? undefined : cp.apply}
        coupons={cp.list}
        subtotal={co.hold?.subtotal}
        onPickCoupon={cp.pick}
        onRemoveCoupon={cp.remove}
        discount={isResale ? 0 : cp.discount}
      />
      </>
      )}
    </CheckoutFrame>
    <EventTermsDialog open={reading} {...eventTerms} onClose={() => setReading(false)} />
    </>
  )
}
