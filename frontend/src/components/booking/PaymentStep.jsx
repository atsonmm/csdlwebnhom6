import { CreditCard, QrCode as QrIcon, Wallet } from 'lucide-react'
import { formatVND } from '@/utils/format'
import { cn } from '@/utils/utils'
import { TextField } from '@/components/auth/fields'
import Button from '@/components/common/Button'
import { useTranslation } from 'react-i18next'

const METHODS = [
  { id: 'qr', label: 'QR ngân hàng', desc: 'Quét mã bằng app ngân hàng', icon: QrIcon },
  { id: 'wallet', label: 'Ví điện tử', desc: 'Thanh toán bằng ứng dụng ví điện tử', icon: Wallet },
  { id: 'card', label: 'Thẻ ATM / Visa / Mastercard', desc: 'Thẻ nội địa và quốc tế', icon: CreditCard },
]

/** Các mã đang có: bấm là dùng luôn; đơn chưa đủ tiền thì ghi còn thiếu bao nhiêu */
function CouponList({ list, subtotal, current, onPick }) {
  const { t } = useTranslation()
  return (
    <ul aria-label={t('Mã đang có')} className="mt-3 divide-y divide-line rounded-sm border border-line">
      {list.map((c) => {
        const missing = c.minOrder - subtotal
        return (
          <li key={c.code} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
            <div className={cn('min-w-0', (c.used || missing > 0) && 'opacity-60')}>
              <p className="break-words font-semibold">
                <span className="tracking-[0.06em]">{c.code}</span> · {t('Giảm {{amount}}', { amount: formatVND(c.amount) })}
              </p>
              {c.minOrder > 0 && <p className="text-xs text-muted">{t('Cho đơn từ {{min}}', { min: formatVND(c.minOrder) })}</p>}
            </div>
            {c.used ? (
              <span className="text-xs text-muted">{t('Đã dùng')}</span>
            ) : missing > 0 ? (
              <span className="text-xs text-muted">{t('Mua thêm {{amount}} để dùng', { amount: formatVND(missing) })}</span>
            ) : current === c.code ? (
              <span className="text-sm font-semibold text-ok">{t('Đang dùng')}</span>
            ) : (
              <button type="button" aria-label={t('Dùng mã {{code}}', { code: c.code })} onClick={() => onPick(c.code)} className="min-h-11 px-2 font-semibold text-accent hover:underline">
                {t('Dùng')}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Bước 2: đồng hồ giữ vé + thông tin người nhận + phương thức thanh toán + mã giảm giá
 *  (hold / onApplyCoupon bỏ trống → ẩn phần tương ứng — mua lại vé không giữ chỗ, không dùng mã; onlyQr: đã nối tài khoản ngân hàng thật → chỉ còn chuyển khoản QR; showBuyer=false → ẩn ô người nhận vé: bước Thanh toán đã lưu người mua ở bước Bảng câu hỏi) */
export default function PaymentStep({ hold, showBuyer = true, buyer, setBuyer, errors, touched, method, setMethod, coupon, couponInput, setCouponInput, couponError, onApplyCoupon, coupons = [], subtotal = 0, onPickCoupon, onRemoveCoupon, discount, onlyQr = false }) {
  const { t } = useTranslation()
  const set = (k) => (e) => setBuyer((b) => ({ ...b, [k]: e.target.value }))

  return (
    <div className="animate-pop space-y-6">
      {showBuyer && (
      <section className="rounded-sm border border-line bg-surface p-5 sm:p-6">
        <h2 className="font-display text-xl font-medium">{t('Thông tin nhận vé')}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <TextField className="sm:col-span-2" label={t('Họ và tên')} autoComplete="name" maxLength={80} value={buyer.name} onChange={set('name')} error={touched && errors.name} />
          <TextField label={t('Email nhận vé')} type="email" autoComplete="email" value={buyer.email} onChange={set('email')} error={touched && errors.email} />
          <TextField label={t('Số điện thoại')} type="tel" autoComplete="tel" value={buyer.phone} onChange={set('phone')} error={touched && errors.phone} />
        </div>
      </section>
      )}

      <section className="rounded-sm border border-line bg-surface p-5 sm:p-6">
        <h2 className="font-display text-xl font-medium">{t('Phương thức thanh toán')}</h2>
        <div role="radiogroup" className="mt-4 space-y-3">
          {METHODS.filter((m) => !onlyQr || m.id === 'qr').map(({ id, label, desc, icon: Icon }) => {
            const active = method === id
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setMethod(id)}
                className={cn('flex w-full items-center gap-4 rounded-sm border p-4 text-left transition', active ? 'border-accent bg-accent/10' : 'border-line hover:border-ink')}
              >
                <span className={cn('grid size-5 shrink-0 place-items-center rounded-full border border-line', active && 'bg-ink')}>
                  {active && <span className="size-2 rounded-full bg-bg" />}
                </span>
                <Icon className="size-6 shrink-0" />
                <span>
                  <span className="block font-bold">{t(label)}</span>
                  <span className="block text-xs text-muted">{t(desc)}</span>
                </span>
              </button>
            )
          })}
        </div>

        {onApplyCoupon && (
        <div className="mt-6">
          <p className="mb-2 text-sm font-bold">{t('Mã giảm giá')}</p>
          <div className="flex gap-2">
            <input
              value={couponInput}
              maxLength={40}
              onChange={(e) => setCouponInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onApplyCoupon()}
              placeholder="VD: TICKETNOW88"
              aria-label={t('Mã giảm giá')}
              className="h-11 min-w-0 flex-1 rounded-sm border border-line bg-white px-4 text-sm uppercase tracking-[0.1em] outline-none focus:border-accent"
            />
            <Button variant="dark" onClick={onApplyCoupon} className="h-11">
              {t('Áp dụng')}
            </Button>
          </div>
          {couponError && <p className="mt-1.5 text-xs font-medium text-danger">{couponError}</p>}
          {coupon && !couponError && (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 text-xs font-medium text-ok">
              {discount ? t('✓ Đã áp dụng {{code}}', { code: coupon.code }) : t('Mã {{code}} cần đơn từ {{v1}}', { code: coupon.code, v1: formatVND(coupon.minOrder) })}
              <button type="button" onClick={onRemoveCoupon} className="min-h-11 px-1 text-sm font-semibold text-accent hover:underline md:min-h-9">
                {t('Bỏ mã')}
              </button>
            </p>
          )}
          {coupons.length > 0 && <CouponList list={coupons} subtotal={subtotal} current={discount ? coupon.code : null} onPick={onPickCoupon} />}
        </div>
        )}
      </section>
    </div>
  )
}
