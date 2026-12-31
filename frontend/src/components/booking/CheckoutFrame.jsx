import { CalendarDays, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import Container from '@/components/common/Container'
import { cn } from '@/utils/utils'
import { formatVND } from '@/utils/format'
import { COMPANY } from '@/constants/policies'
import { Steps } from './BookingParts'
import LeaveOrderDialog from './LeaveOrderDialog'
import { useTranslation } from 'react-i18next'

const pad = (n) => String(n).padStart(2, '0')

/**
 * Banner sự kiện đang đặt vé: ảnh nền làm mờ, bên trái tên + giờ/ngày + địa điểm, bên phải khung kính "Hoàn tất đặt vé trong" với hai ô đỏ phút : giây.
 * Dưới 3 phút thì hai ô nhấp nháy.
 */
function CheckoutBar({ hold, left }) {
  const { t } = useTranslation()
  const urgent = left.minutes < 3
  const day = new Date(hold.start).toLocaleDateString('vi-VN', { day: '2-digit', month: 'long', year: 'numeric' })
  const box = cn('flex h-12 min-w-12 items-center justify-center rounded-sm bg-danger px-2 text-2xl font-bold tabular-nums text-white sm:h-14 sm:min-w-14 sm:text-3xl', urgent && 'animate-pulse')
  return (
    <section className="relative overflow-hidden bg-[#3a0d0d] text-white">
      {/* Nền mờ: ảnh banner/poster của sự kiện; chưa có ảnh thì dùng mảng màu đỏ sẫm mờ để vẫn có chiều sâu */}
      {hold.banner ? (
        <img src={hold.banner} alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover opacity-70 blur-lg" />
      ) : (
        <div aria-hidden className="absolute inset-0 scale-110 blur-2xl [background:radial-gradient(circle_at_20%_30%,#b3261e_0,transparent_45%),radial-gradient(circle_at_80%_70%,#7a1f3d_0,transparent_50%),#3a0d0d]" />
      )}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/30 to-black/50" />
      <Container className="relative flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:py-6">
        <div className="min-w-0 sm:max-w-[60%]">
          <h1 className="line-clamp-2 border-b border-white/40 pb-3 font-sans text-lg font-bold uppercase leading-tight sm:text-2xl">{hold.title}</h1>
          <p className="mt-3 flex items-center gap-2 text-sm font-semibold">
            <CalendarDays aria-hidden className="size-5 shrink-0" />
            {hold.startTime} – {hold.endTime}, {day}
          </p>
          <p className="mt-2 flex items-center gap-2 text-sm font-semibold uppercase">
            <MapPin aria-hidden className="size-5 shrink-0" />
            <span className="min-w-0 truncate">{hold.venue}</span>
          </p>
        </div>
        <div className="flex w-full shrink-0 items-center justify-between gap-3 rounded-sm border border-white/30 bg-white/15 p-3 text-center backdrop-blur-sm sm:block sm:w-52 sm:p-4">
          <p className="text-sm font-medium">{t('Hoàn tất đặt vé trong')}</p>
          <p role="timer" aria-label={t('Thời gian còn lại')} className="flex items-center justify-center gap-2 sm:mt-3">
            <span className={box}>{pad(left.minutes)}</span>
            <span aria-hidden className="text-2xl font-bold">:</span>
            <span className={box}>{pad(left.seconds)}</span>
          </p>
        </div>
      </Container>
    </section>
  )
}
/**
 * Khung tập trung của các trang đếm giờ (Bảng câu hỏi / Thanh toán): thanh đỏ dính trên cùng (sự kiện + đồng hồ đếm lùi), các bước, nội dung chính,
 * cột tóm tắt đơn (vé, tổng tiền, nút chính) + hộp thoại "Hủy đơn hàng?". Chỉ hiển thị — logic ở useCheckout.
 * `action` là nút chính của trang (đặt dưới tổng tiền). Không có nút "Chọn lại vé": từ bước Bảng câu hỏi trở đi không quay lại chọn vé được
 * (rời hẳn = hủy đơn). Khung trang bao ngoài là CheckoutLayout (không có tìm kiếm, danh mục, chân trang).
 */
export default function CheckoutFrame({ co, step, discount, total, action, children }) {
  const { t } = useTranslation()
  const { hold, status, error, left, guard } = co
  if (status === 'loading') return <Container className="py-20 text-center text-sm text-muted">{t('Đang tải đơn giữ chỗ…')}</Container>
  if (status === 'expired') return <Container className="py-20 text-center text-sm text-muted">{t('Đang chuyển về trang chọn vé…')}</Container>
  if (status === 'error' || !hold) {
    return (
      <Container className="py-20 text-center">
        <p className="text-sm text-muted">{error || t('Không tải được đơn giữ chỗ.')}</p>
        <Link to="/" className="mt-3 inline-block text-sm font-semibold underline">{t('Về trang chủ')}</Link>
      </Container>
    )
  }
  const off = discount ?? hold.discount ?? 0
  const sum = total ?? hold.total

  return (
    <>
      <CheckoutBar hold={hold} left={left} />
      <Container className="py-6 md:py-10">
        <div className="mb-6 max-w-xl">
          <Steps step={step} />
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start lg:gap-10">
          <div className="min-w-0">
            {hold.kind === 'resale' && hold.resale && (
              <section aria-label={t('Vé bán lại')} className="mb-6 rounded-sm border border-accent/40 bg-accent/10 p-4 text-sm">
                <p className="font-bold">{t('Vé bán lại từ người dùng, không phải từ BTC')}</p>
                <p className="mt-1 text-muted">
                  {t('Giá gốc')} <s>{formatVND(hold.resale.originalPrice)}</s> → <b className="text-ink">{formatVND(hold.resale.price)}</b>
                  {hold.resale.discountPct > 0 && <> (−{hold.resale.discountPct}%)</>}
                  {hold.seats.length > 0 && <> · {t('Ghế:')} {hold.seats.map((s) => s.label).join(', ')}</>}
                </p>
              </section>
            )}
            {children}
          </div>
          <aside className="space-y-4 rounded-sm border border-line bg-surface p-5 lg:sticky lg:top-24">
            <div>
              <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-muted">{t('Thông tin đặt vé')}</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {hold.items.map((it) => (
                  <li key={it.tierId} className="flex justify-between gap-3">
                    <span>
                      <span className="block font-semibold">{it.name}</span>
                      <span className="block text-xs text-muted">{formatVND(it.price)}</span>
                    </span>
                    <span className="tabular-nums">× {it.qty}</span>
                  </li>
                ))}
                {hold.seats.length > 0 && <li className="text-xs text-muted">{t('Ghế:')} {hold.seats.map((s) => s.label).join(', ')}</li>}
              </ul>
            </div>
            <dl className="space-y-1 border-t border-line pt-3 text-sm">
              <div className="flex justify-between"><dt>{t('Tạm tính')}</dt><dd>{formatVND(hold.subtotal)}</dd></div>
              {off > 0 && <div className="flex justify-between text-ok"><dt>{t('Giảm giá')}</dt><dd>−{formatVND(off)}</dd></div>}
              <div className="flex justify-between font-bold"><dt>{t('Tổng tiền')}</dt><dd className="text-lg font-semibold">{formatVND(sum)}</dd></div>
            </dl>
            {action}
            <p className="border-t border-line pt-3 text-xs text-muted">
              {t('Cần hỗ trợ?')} <a href={`mailto:${COMPANY.email}`} className="break-all font-semibold text-ink underline underline-offset-2">{COMPANY.email}</a>
            </p>
          </aside>
        </div>

        <LeaveOrderDialog open={guard.open} busy={guard.busy} onStay={guard.stay} onLeave={guard.leave} />
      </Container>
    </>
  )
}