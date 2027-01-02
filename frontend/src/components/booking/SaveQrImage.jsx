import { useState } from 'react'
import { Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useToast } from '@/components/common/Toast'
import { formatVND } from '@/utils/format'
import { savePaymentImage } from '@/utils/ticketImage'

const pad = (n) => String(n).padStart(2, '0')
const clock = (iso) => {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** Nút lưu mã QR chuyển khoản thành ảnh, để chọn ảnh đó trong ứng dụng ngân hàng trên cùng điện thoại. transfer: như API /payment trả về */
export default function SaveQrImage({ transfer, expiresAt }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try {
      const saved = await savePaymentImage({
        memo: transfer.memo,
        title: t('Chuyển khoản bằng mã QR'),
        rows: [
          [t('Số tiền'), formatVND(transfer.amount)],
          [t('Ngân hàng'), transfer.bank],
          [t('Số tài khoản'), transfer.account],
          [t('Chủ tài khoản'), transfer.holder],
          [t('Nội dung'), transfer.memo],
          ...(expiresAt ? [[t('Chỉ chuyển trước'), clock(expiresAt)]] : []),
        ],
        qr: transfer.qr,
        foot: t('Giữ nguyên số tiền và nội dung. Mỗi đơn chỉ chuyển một lần.'),
      })
      if (saved) toast(t('Đã lưu ảnh QR'))
    } catch {
      toast(t('Chưa lưu được ảnh. Bạn hãy chụp màn hình mã QR.'))
    }
    setBusy(false)
  }
  return (
    <button type="button" onClick={save} disabled={busy} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent hover:underline disabled:opacity-50">
      <Download aria-hidden className="size-4" /> {t('Lưu ảnh QR')}
    </button>
  )
}
