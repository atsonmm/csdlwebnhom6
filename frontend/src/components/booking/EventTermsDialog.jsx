import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useEscapeKey } from '@/hooks'

/** Đọc điều khoản riêng của sự kiện ngay tại bước Thanh toán. Chỉ để đọc: ô đồng ý nằm ở dưới tổng tiền */
export default function EventTermsDialog({ open, terms, question, onClose }) {
  const { t } = useTranslation()
  useEscapeKey(onClose, open)
  if (!open) return null

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/60 p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="event-terms-title" className="flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-sm border border-line bg-surface">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id="event-terms-title" className="font-display text-xl font-medium">{t('Điều khoản của sự kiện')}</h2>
          <button type="button" autoFocus aria-label={t('Đóng')} onClick={onClose} className="grid size-11 place-items-center rounded-full border border-line hover:bg-bg">
            <X className="size-4" />
          </button>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-5 text-sm leading-relaxed text-ink/80">
          {/* Câu đồng ý ban tổ chức tự viết trong bảng câu hỏi */}
          {question && <p className="font-semibold text-ink">{question.label}</p>}
          {question?.help && <p>{question.help}</p>}
          {(terms || '').split(/\n\s*\n/).filter(Boolean).map((p, i) => (
            <p key={i} className="whitespace-pre-line">{p}</p>
          ))}
        </div>
      </div>
    </div>
  )
}
