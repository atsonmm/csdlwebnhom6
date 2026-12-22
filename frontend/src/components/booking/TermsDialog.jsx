import { useState } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { POLICIES } from '@/constants/policies'
import { useEscapeKey } from '@/hooks'
import Button from '@/components/common/Button'

function PolicyBody({ doc }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-4">
      <p>{t(doc.intro)}</p>
      {doc.sections.map((s) => (
        <section key={s.heading}>
          <h3 className="font-bold text-ink">{t(s.heading)}</h3>
          {s.paragraphs?.map((p) => (
            <p key={p.slice(0, 40)} className="mt-1.5">{t(p)}</p>
          ))}
          {s.list && (
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              {s.list.map((li) => (
                <li key={li.slice(0, 40)}>{t(li)}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}

/**
 * Điều khoản dịch vụ hiện TRƯỚC khi vào trang chọn vé: điều khoản riêng của sự kiện (nếu BTC có viết),
 * Điều khoản sử dụng và Chính sách đổi trả của nền tảng. Phải tích "đã đọc và đồng ý" mới đi tiếp.
 */
export default function TermsDialog({ open, eventTerms, onAccept, onClose }) {
  const { t } = useTranslation()
  const [agreed, setAgreed] = useState(false)
  useEscapeKey(onClose, open)
  if (!open) return null

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/60 p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="terms-title" className="flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-sm border border-line bg-surface">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id="terms-title" className="font-display text-xl font-medium">{t('Điều khoản dịch vụ')}</h2>
          <button type="button" aria-label={t('Đóng')} onClick={onClose} className="grid size-9 place-items-center rounded-full border border-line hover:bg-bg">
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 text-sm leading-relaxed text-ink/80">
          <p className="rounded-sm border border-accent/40 bg-accent/10 p-3 text-ink">
            {t('Vui lòng đọc kỹ các điều khoản dưới đây trước khi chọn vé. Bạn cần đồng ý để tiếp tục mua vé.')}
          </p>
          {eventTerms && (
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-accent">{t('Điều khoản của sự kiện')}</h3>
              {eventTerms.split(/\n\s*\n/).map((p) => (
                <p key={p.slice(0, 32)} className="mt-1.5 whitespace-pre-line">{p}</p>
              ))}
            </section>
          )}
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-accent">{t(POLICIES.terms.title)}</h3>
            <PolicyBody doc={POLICIES.terms} />
          </section>
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-accent">{t(POLICIES.refund.title)}</h3>
            <PolicyBody doc={POLICIES.refund} />
          </section>
        </div>

        <div className="space-y-3 border-t border-line px-5 py-4">
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-ok" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>{t('Tôi đã đọc và đồng ý với Điều khoản sử dụng, Chính sách đổi trả vé và điều khoản của sự kiện.')}</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="light" onClick={onClose}>{t('Để sau')}</Button>
            <Button variant="accent" disabled={!agreed} onClick={onAccept}>{t('Đồng ý & chọn vé')}</Button>
          </div>
        </div>
      </div>
    </div>
  )
}
