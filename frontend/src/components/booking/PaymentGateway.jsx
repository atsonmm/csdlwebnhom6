import { useState } from 'react'
import { ArrowLeft, CreditCard, Copy, Loader2, Lock, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { formatVND } from '@/utils/format'
import { cn } from '@/utils/utils'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import QrCode from './QrCode'

/* ==========================================================================
   Trang thanh toán theo phương thức đã chọn (sau bước "Thanh toán"):
   - QrPayment: mã QR chuyển khoản ngân hàng (+ ví điện tử dùng chung khung)
   - CardPayment: điền thẻ Visa / Mastercard
   transfer (máy chủ trả về khi đã cấu hình tài khoản nhận tiền): QR chuyển khoản thật; transfer.auto = vé tự hiện khi tiền về.
   Không có transfer = mô phỏng. Thẻ luôn là mô phỏng: KHÔNG gửi số thẻ đi đâu cả, chỉ kiểm tra trên trình duyệt.
   Bấm xác nhận → onConfirm() (gọi máy chủ xác nhận đơn) → nhận vé.
   ========================================================================== */

/** Tài khoản hiển thị ở chế độ mô phỏng. Tài khoản thật cấu hình ở máy chủ (BANK_CODE, BANK_ACCOUNT…), không ghi vào đây */
export const BANK = { name: '[TÊN NGÂN HÀNG]', bin: '970000', account: '[SỐ TÀI KHOẢN]', holder: 'CONG TY TICKETNOW' }

function DemoNote() {
  const { t } = useTranslation()
  return (
    <p className="flex items-start gap-2 rounded-sm border border-dashed border-line bg-bg p-3 text-xs text-muted">
      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" />
      {t('Môi trường thử nghiệm: chưa kết nối cổng thanh toán thật, không trừ tiền và không lưu thông tin thanh toán.')}
    </p>
  )
}

/** Bản demo thu ít hơn giá vé: nói rõ số tiền thật phải chuyển */
function SmallAmountNote({ amount, total }) {
  const { t } = useTranslation()
  if (amount >= total) return null
  return (
    <p className="flex items-start gap-2 rounded-sm border border-dashed border-line bg-bg p-3 text-xs text-muted">
      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" />
      {t('Web đồ án: đơn {{total}} nhưng bạn chỉ cần chuyển {{amount}}. Đây là tiền thật, sự kiện là dữ liệu mẫu.', { total: formatVND(total), amount: formatVND(amount) })}
    </p>
  )
}

function CopyRow({ label, value }) {
  const { t } = useTranslation()
  const toast = useToast()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(value))
      toast(t('Đã sao chép'))
    } catch {
      toast(t('Không sao chép được'))
    }
  }
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-b-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="flex items-center gap-2 text-right text-sm font-semibold">
        <span className="break-all">{value}</span>
        <button type="button" onClick={copy} aria-label={t('Sao chép {{label}}', { label })} className="grid size-8 shrink-0 place-items-center rounded-sm border border-line hover:bg-bg">
          <Copy className="size-3.5" />
        </button>
      </dd>
    </div>
  )
}

/** Trang 1 · Mã QR chuyển khoản ngân hàng (ví điện tử dùng chung khung, chỉ khác tiêu đề) */
export function QrPayment({ orderId, amount: total, transfer, wallet = false, busy, onConfirm, onBack }) {
  const { t } = useTranslation()
  const amount = transfer ? transfer.amount : total
  const receiver = transfer ? { name: transfer.bank, account: transfer.account, holder: transfer.holder } : BANK
  const code = String(orderId).replace(/[^0-9A-Za-z]/g, '').toUpperCase()
  const memo = code.startsWith('TN') ? code : `TN${code}` // nội dung chuyển khoản = mã đơn (đã có tiền tố TN)
  // Nội dung mã: thông tin chuyển khoản dạng chữ (đủ để app đọc được tài khoản, số tiền, nội dung)
  const payload = transfer ? transfer.qr : `${BANK.bin}|${BANK.account}|${BANK.holder}|${amount}|${memo}`

  return (
    <section className="animate-pop space-y-5 rounded-sm border border-line bg-surface p-5 sm:p-6">
      <button type="button" onClick={onBack} disabled={busy} className="flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink disabled:opacity-50">
        <ArrowLeft className="size-4" /> {t('Đổi phương thức thanh toán')}
      </button>
      <div>
        <h2 className="font-display text-2xl font-medium">{wallet ? t('Thanh toán bằng ví điện tử') : t('Chuyển khoản bằng mã QR')}</h2>
        <p className="mt-1 text-sm text-muted">
          {wallet ? t('Mở ứng dụng ví, chọn “Quét mã” và quét mã bên dưới.') : t('Mở ứng dụng ngân hàng, chọn “Quét mã QR” và quét mã bên dưới. Giữ nguyên số tiền và nội dung chuyển khoản.')}
        </p>
      </div>

      <div className="grid items-start gap-6 sm:grid-cols-[220px_1fr]">
        <div className="mx-auto w-[220px] rounded-sm border border-line bg-white p-3">
          <QrCode value={payload} size={192} className="mx-auto" />
          <p className="mt-2 text-center text-xs font-semibold tracking-[0.1em] text-ink">{wallet ? t('QUÉT BẰNG VÍ') : 'VIETQR · NAPAS 247'}</p>
        </div>
        <dl className="rounded-sm border border-line bg-bg px-4">
          <CopyRow label={t('Ngân hàng')} value={receiver.name} />
          <CopyRow label={t('Số tài khoản')} value={receiver.account} />
          <CopyRow label={t('Chủ tài khoản')} value={receiver.holder} />
          <CopyRow label={t('Số tiền')} value={formatVND(amount)} />
          <CopyRow label={t('Nội dung')} value={memo} />
        </dl>
      </div>

      {transfer ? <SmallAmountNote amount={amount} total={total} /> : <DemoNote />}
      {transfer && <p className="text-xs text-muted">{t('Đang dùng điện thoại? Chụp màn hình mã QR rồi chọn ảnh đó trong mục quét QR của ứng dụng ngân hàng.')}</p>}
      {transfer?.auto ? (
        <p role="status" className="flex items-center justify-center gap-2 rounded-sm border border-line bg-bg p-4 text-sm font-semibold">
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          {t('Đang chờ tiền về… Vé sẽ tự hiện ở đây, đừng đóng trang.')}
        </p>
      ) : (
        <Button variant="accent" size="lg" className="w-full" disabled={busy} onClick={onConfirm}>
          {busy ? t('Đang kiểm tra giao dịch…') : t('Tôi đã chuyển khoản {{v0}}', { v0: formatVND(amount) })}
        </Button>
      )}
    </section>
  )
}

/* ---------- Thẻ Visa / Mastercard ---------- */
const digits = (s) => s.replace(/\D/g, '')

/** Visa: bắt đầu 4. Mastercard: 51–55 hoặc 2221–2720 */
export function cardBrand(num) {
  const n = digits(num)
  if (/^4/.test(n)) return 'visa'
  if (/^5[1-5]/.test(n)) return 'mastercard'
  const p4 = Number(n.slice(0, 4))
  if (n.length >= 4 && p4 >= 2221 && p4 <= 2720) return 'mastercard'
  return null
}

/** Kiểm tra số thẻ theo thuật toán Luhn */
export function luhn(num) {
  const n = digits(num)
  let sum = 0
  for (let i = 0; i < n.length; i++) {
    let d = Number(n[n.length - 1 - i])
    if (i % 2 === 1) {
      d *= 2
      if (d > 9) d -= 9
    }
    sum += d
  }
  return n.length >= 13 && sum % 10 === 0
}

export function validateCard(card, now = new Date()) {
  const e = {}
  const n = digits(card.number)
  if (!cardBrand(n)) e.number = 'Chỉ nhận thẻ Visa hoặc Mastercard'
  else if (n.length !== 16 || !luhn(n)) e.number = 'Số thẻ không hợp lệ'
  if (card.name.trim().length < 3) e.name = 'Nhập tên in trên thẻ'
  const m = /^(\d{2})\/(\d{2})$/.exec(card.expiry)
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) e.expiry = 'Định dạng MM/YY'
  else {
    const end = new Date(2000 + Number(m[2]), Number(m[1]), 1) // ngày đầu tháng SAU tháng hết hạn
    if (end <= now) e.expiry = 'Thẻ đã hết hạn'
  }
  if (!/^\d{3}$/.test(card.cvv)) e.cvv = 'CVV gồm 3 chữ số'
  return e
}

const fmtNumber = (v) => digits(v).slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ')
const fmtExpiry = (v) => {
  const d = digits(v).slice(0, 4)
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d
}

function Field({ label, error, className, ...props }) {
  const { t } = useTranslation()
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      <input
        {...props}
        aria-invalid={Boolean(error)}
        className={cn('h-11 w-full rounded-sm border bg-white px-3 text-sm outline-none focus:border-accent', error ? 'border-danger' : 'border-line')}
      />
      {error && <span className="mt-1 block text-xs font-medium text-danger">{t(error)}</span>}
    </label>
  )
}

/** Trang 2 · Điền thông tin thẻ Visa / Mastercard */
export function CardPayment({ amount, busy, onConfirm, onBack }) {
  const { t } = useTranslation()
  const [card, setCard] = useState({ number: '', name: '', expiry: '', cvv: '' })
  const [touched, setTouched] = useState(false)
  const errors = validateCard(card)
  const brand = cardBrand(card.number)
  const set = (k, fmt = (v) => v) => (e) => setCard((c) => ({ ...c, [k]: fmt(e.target.value) }))

  const submit = (e) => {
    e.preventDefault()
    setTouched(true)
    if (Object.keys(errors).length === 0) onConfirm()
  }

  return (
    <form onSubmit={submit} noValidate autoComplete="off" className="animate-pop space-y-5 rounded-sm border border-line bg-surface p-5 sm:p-6">
      <button type="button" onClick={onBack} disabled={busy} className="flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink disabled:opacity-50">
        <ArrowLeft className="size-4" /> {t('Đổi phương thức thanh toán')}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-medium">{t('Thanh toán bằng thẻ')}</h2>
        <div className="flex gap-2 text-[11px] font-bold tracking-[0.1em]">
          <span className={cn('rounded-sm border px-2 py-1', brand === 'visa' ? 'border-ink bg-ink text-bg' : 'border-line text-muted')}>VISA</span>
          <span className={cn('rounded-sm border px-2 py-1', brand === 'mastercard' ? 'border-ink bg-ink text-bg' : 'border-line text-muted')}>MASTERCARD</span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          className="sm:col-span-2"
          label={t('Số thẻ')}
          inputMode="numeric"
          placeholder="1234 5678 9012 3456"
          value={card.number}
          onChange={set('number', fmtNumber)}
          error={touched && errors.number}
        />
        <Field
          className="sm:col-span-2"
          label={t('Tên in trên thẻ')}
          placeholder="NGUYEN VAN A"
          value={card.name}
          onChange={set('name', (v) => v.toUpperCase())}
          error={touched && errors.name}
        />
        <Field label={t('Ngày hết hạn')} inputMode="numeric" placeholder="MM/YY" value={card.expiry} onChange={set('expiry', fmtExpiry)} error={touched && errors.expiry} />
        <Field label="CVV" type="password" inputMode="numeric" placeholder="•••" value={card.cvv} onChange={set('cvv', (v) => digits(v).slice(0, 3))} error={touched && errors.cvv} />
      </div>

      <p className="flex items-center gap-2 text-xs text-muted">
        <Lock className="size-3.5" /> {t('Thông tin thẻ được mã hoá và không lưu trên TicketNow.')}
      </p>
      <DemoNote />
      <Button type="submit" variant="accent" size="lg" className="w-full" disabled={busy}>
        <CreditCard className="size-5" />
        {busy ? t('Đang xử lý thanh toán…') : t('Xác nhận thanh toán {{v0}}', { v0: formatVND(amount) })}
      </Button>
    </form>
  )
}
