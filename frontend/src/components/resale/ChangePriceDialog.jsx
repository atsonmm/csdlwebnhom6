import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import EventFormDialog from '@/components/event/EventFormDialog'
import { priceError, toPrice } from '@/hooks/useResale'
import { inputCls } from '@/pages/Organizer/create/ui'
import { formatVND } from '@/utils/format'

/** Hộp đổi giá một tin đang bán. onSave(giá) ném lỗi → hiện câu lỗi trong hộp */
export default function ChangePriceDialog({ listing: l, onSave, onClose }) {
  const { t } = useTranslation()
  const [text, setText] = useState(l.price.toLocaleString('vi-VN'))
  const price = toPrice(text)
  const err = priceError(price, l.originalPrice)
  const held = l.heldQty > 0
  const fee = Math.floor((price * (l.feePct || 0)) / 100)
  return (
    <EventFormDialog title={t('Sửa giá')} event={{ title: l.title }} ready={!held && !err && price !== l.price} submitLabel={t('Lưu giá mới')} onSubmit={() => onSave(price)} onClose={onClose}>
      <p className="text-sm">{l.tier.name} · {t('Giá gốc')} {formatVND(l.originalPrice)}</p>
      <label className="block">
        <span className="mb-1 block text-sm font-bold">{t('Giá mới mỗi vé')}</span>
        <input
          className={`${inputCls} text-right tabular-nums`}
          inputMode="numeric"
          autoComplete="off"
          value={text}
          disabled={held}
          aria-invalid={Boolean(err)}
          onChange={(e) => setText(toPrice(e.target.value.slice(0, 15)) ? toPrice(e.target.value.slice(0, 15)).toLocaleString('vi-VN') : '')}
        />
      </label>
      {err ? (
        <p className="text-sm font-semibold text-danger">{err}</p>
      ) : (
        <p className="text-sm">
          {t('Bạn nhận được mỗi vé')}: <b className="tabular-nums text-ok">{formatVND(price - fee)}</b>
          {l.feePct > 0 && <span className="text-muted"> ({t('Phí nền tảng {{pct}}%', { pct: l.feePct })})</span>}
        </p>
      )}
      {l.soldQty > 0 && <p className="text-sm text-muted">{t('Giá mới chỉ áp dụng cho vé chưa bán. Tiền của vé đã bán giữ nguyên.')}</p>}
      {held && (
        <p role="alert" className="rounded-sm bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
          {t('Đang có người giữ chỗ để mua nên chưa đổi giá được. Bạn thử lại sau ít phút nhé.')}
        </p>
      )}
    </EventFormDialog>
  )
}
