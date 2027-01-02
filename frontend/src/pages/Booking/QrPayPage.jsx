import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, ArrowLeft, Loader2 } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import LoginGate from '@/components/auth/LoginGate'
import LeaveOrderDialog from '@/components/booking/LeaveOrderDialog'
import OrderDone from '@/components/booking/OrderDone'
import { CopyRow, SmallAmountNote } from '@/components/booking/PaymentGateway'
import QrCode from '@/components/booking/QrCode'
import SaveQrImage from '@/components/booking/SaveQrImage'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import { useToast } from '@/components/common/Toast'
import { useAuth } from '@/context/AuthProvider'
import { useOrders } from '@/context/OrdersProvider'
import { useCheckout } from '@/hooks/useCheckout'
import { confirmOrder, getPaymentStatus, startPayment } from '@/services/checkout'
import { formatVND } from '@/utils/format'
import { cn } from '@/utils/utils'
import { usePageTitle } from '@/hooks/usePageTitle'

const pad = (n) => String(n).padStart(2, '0')
const POLL_MS = 3000

/** Đồng hồ giữ đơn ở đầu khung; dưới 3 phút thì đỏ và nhấp nháy */
function Timer({ left }) {
  const { t } = useTranslation()
  const urgent = left.minutes < 3
  const box = cn('grid h-10 min-w-10 place-items-center rounded-sm px-1.5 text-lg font-bold tabular-nums', urgent ? 'animate-pulse bg-danger text-white' : 'bg-ink text-bg')
  return (
    <div className="flex items-center gap-3">
      <span className="text-sm text-muted">{t('Đơn hết hạn sau')}</span>
      <p role="timer" aria-label={t('Thời gian còn lại')} className="flex items-center gap-1.5">
        <span className={box}>{pad(left.minutes)}</span>
        <span aria-hidden className="font-bold">:</span>
        <span className={box}>{pad(left.seconds)}</span>
      </p>
    </div>
  )
}

/**
 * Trang QR chuyển khoản THẬT: /dat-ve/:orderId/thanh-toan/qr (máy chủ đã cấu hình tài khoản nhận tiền; chưa thì về trang Thanh toán).
 * Có đường dẫn riêng nên tải lại trang vẫn còn mã. Mã giảm giá đọc từ đơn (đã chốt ở trang Thanh toán): gọi startPayment
 * với mã rỗng sẽ XOÁ giảm giá của đơn và đổi số tiền.
 * transfer.auto: hỏi máy chủ mỗi 3 giây, tiền về thì vé tự hiện. Không auto: khách tự bấm "Tôi đã chuyển khoản".
 */
export default function QrPayPage() {
  const { t } = useTranslation()
  usePageTitle(t('Thanh toán'))
  const { orderId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { user, ready } = useAuth()
  const { addOrder } = useOrders()
  const [order, setOrder] = useState(null) // đơn đã thanh toán (có vé)
  const [transfer, setTransfer] = useState(null) // { bank, account, holder, amount, total, memo, qr, auto }
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [paying, setPaying] = useState(false)
  const payPath = `/dat-ve/${orderId}/thanh-toan`
  const co = useCheckout(orderId, { done: paying || Boolean(order), backTo: payPath })
  const { hold, status, left, guard, pickPath } = co

  const finish = useCallback((paid) => {
    addOrder(paid)
    setOrder(paid)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    toast(t('Thanh toán thành công! 🎉'))
  }, [addOrder, toast, t])

  /** Đơn không còn giữ (409 / 410) có thể vì tiền VỪA về: xem đã trả chưa trước khi báo hết giờ */
  const failed = async (err) => {
    if (err.status === 409 || err.status === 410) {
      const res = await getPaymentStatus(orderId).catch(() => null)
      if (res?.order) return finish(res.order)
      toast(err.message)
      return navigate(pickPath, { replace: true })
    }
    if (err.status === 400) {
      toast(err.message)
      return navigate(/trả lời/i.test(err.message) ? `/dat-ve/${orderId}/cau-hoi` : payPath, { replace: true })
    }
    return setError(err.message)
  }

  const loaded = status === 'ready' && Boolean(hold)
  useEffect(() => {
    if (!loaded) return undefined
    if (!hold.payment || !hold.buyer) {
      navigate(payPath, { replace: true }) // máy chủ đang mô phỏng / chưa điền người nhận: trang Thanh toán tự xử lý
      return undefined
    }
    let alive = true
    setError('')
    startPayment(orderId, hold.coupon).then((d) => alive && setTransfer(d), (err) => alive && failed(err))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, orderId, attempt])

  const waiting = Boolean(transfer?.auto && !order)
  useEffect(() => {
    if (!waiting) return undefined
    let alive = true
    let timer
    const ask = async () => {
      const res = await getPaymentStatus(orderId).catch(() => null) // mất mạng: lượt sau hỏi lại
      if (!alive) return
      if (res?.order) finish(res.order)
      else timer = setTimeout(ask, POLL_MS)
    }
    timer = setTimeout(ask, POLL_MS)
    return () => {
      alive = false
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, orderId])

  const confirm = async () => {
    setPaying(true)
    try {
      finish(await confirmOrder(orderId, { method: 'qr', coupon: hold.coupon }))
    } catch (err) {
      await failed(err)
    } finally {
      setPaying(false)
    }
  }

  const note = (text) => <Container className="py-20 text-center text-sm text-muted">{text}</Container>
  if (!ready) return note(t('Đang tải…'))
  if (!user) return <Container className="py-10"><LoginGate title={t('Đăng nhập để thanh toán')} desc={t('Đơn giữ chỗ gắn với tài khoản của bạn.')} /></Container>
  if (order) return <OrderDone order={order} />
  if (status === 'expired') return note(t('Đang chuyển về trang chọn vé…'))
  if (status === 'error' || error) {
    return (
      <Container className="space-y-4 py-20 text-center">
        <p role="alert" className="text-sm text-muted">{error || co.error}</p>
        <Button variant="accent" onClick={() => (error ? setAttempt((n) => n + 1) : co.reload())}>{t('Thử lại')}</Button>
      </Container>
    )
  }
  if (!transfer) return note(t('Đang tạo mã QR…'))

  const steps = [
    t('Mở ứng dụng ngân hàng, chọn “Quét mã QR”.'),
    t('Quét mã, giữ nguyên số tiền và nội dung.'),
    transfer.auto ? t('Chuyển xong, chờ vài giây để vé tự hiện.') : t('Chuyển xong, bấm “Tôi đã chuyển khoản”.'),
  ]

  return (
    <Container className="py-4 md:py-8">
      <div className="mx-auto max-w-5xl rounded-sm border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-6 sm:py-4">
          <h1 className="font-display text-xl font-medium sm:text-2xl">{t('Chuyển khoản bằng mã QR')}</h1>
          <Timer left={left} />
        </div>

        <div className="p-4 sm:p-6">
          <p className="mb-5 flex items-start gap-2.5 rounded-sm border border-accent/40 bg-accent/10 p-3 text-sm">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
            {t('Đừng đóng trang cho tới khi vé hiện. Mỗi đơn chỉ chuyển một lần.')}
          </p>

          {/* Điện thoại: số tiền → QR → thông tin. Máy tính: cột trái số tiền + thông tin, cột phải QR */}
          <div className="grid gap-x-8 md:grid-cols-2 md:grid-rows-[auto_1fr]">
            <div className="rounded-sm bg-bg p-4 text-center sm:p-5 md:rounded-b-none md:text-left">
              <p className="text-sm text-muted">{t('Số tiền cần chuyển')}</p>
              <p className="mt-1 font-display text-4xl font-medium tabular-nums text-accent">{formatVND(transfer.amount)}</p>
              <p className="mt-1.5 text-sm text-muted">{t('Giá trị đơn hàng')}: <b className="text-ink">{formatVND(transfer.total)}</b></p>
            </div>

            <section aria-label={t('Mã QR chuyển khoản')} className="flex flex-col items-center py-6 md:row-span-2 md:py-0">
              <div className="w-full max-w-[300px] rounded-sm border border-ink bg-white p-3">
                <QrCode value={transfer.qr} size={272} label={t('Mã QR chuyển khoản')} className="mx-auto h-auto w-full" />
                <p className="mt-1 text-center text-xs font-semibold tracking-[0.1em] text-[#17201b]">VIETQR · NAPAS 247</p>
              </div>
              <SaveQrImage transfer={transfer} expiresAt={hold.expiresAt} />
              <p className="mt-1 text-center text-xs text-muted">{t('Dùng được với ứng dụng ngân hàng hỗ trợ VietQR.')}</p>
              <ol className="mt-4 w-full max-w-sm space-y-2 text-sm">
                {steps.map((s, i) => (
                  <li key={s} className="flex items-start gap-2.5">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-xs font-bold text-bg">{i + 1}</span>
                    <span className="pt-0.5">{s}</span>
                  </li>
                ))}
              </ol>
              <div className="mt-5 w-full max-w-sm">
                {transfer.auto ? (
                  <p role="status" className="flex items-center justify-center gap-2 rounded-sm border border-line bg-bg p-3.5 text-sm font-semibold">
                    <Loader2 className="size-5 animate-spin" aria-hidden="true" /> {t('Đang chờ tiền về…')}
                  </p>
                ) : (
                  <Button variant="accent" size="lg" className="w-full" disabled={paying} onClick={confirm}>
                    {paying ? t('Đang kiểm tra giao dịch…') : t('Tôi đã chuyển khoản {{v0}}', { v0: formatVND(transfer.amount) })}
                  </Button>
                )}
              </div>
            </section>

            <div className="rounded-sm bg-bg px-4 pb-4 pt-2 sm:px-5 md:rounded-t-none">
              <h2 className="border-b border-line pb-2 font-sans text-sm font-bold">{hold.title}</h2>
              <dl>
                <CopyRow label={t('Ngân hàng')} value={transfer.bank} />
                <CopyRow label={t('Số tài khoản')} value={transfer.account} />
                <CopyRow label={t('Chủ tài khoản')} value={transfer.holder} />
                <CopyRow label={t('Nội dung (mã đơn)')} value={transfer.memo} />
              </dl>
              <div className="mt-3 space-y-3">
                <SmallAmountNote amount={transfer.amount} total={transfer.total} />
                <p className="text-xs text-muted">{t('Đang dùng điện thoại? Lưu ảnh QR rồi chọn ảnh đó trong mục quét QR của ứng dụng ngân hàng.')}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-4 sm:px-6">
          <button type="button" onClick={() => navigate(payPath)} disabled={paying} className="flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink disabled:opacity-50">
            <ArrowLeft className="size-4" aria-hidden="true" /> {t('Quay lại trang thanh toán')}
          </button>
          <p className="text-xs text-muted">{t('Đã chuyển tiền thì đừng quay lại, hãy chờ vé hiện.')}</p>
        </div>
      </div>
      <LeaveOrderDialog open={guard.open} busy={guard.busy} onStay={guard.stay} onLeave={guard.leave} />
    </Container>
  )
}
