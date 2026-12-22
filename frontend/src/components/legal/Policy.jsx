import { X } from 'lucide-react'
import { useEscapeKey } from '@/hooks'
import { POLICIES } from '@/constants/policies'
import Button from '@/components/common/Button'
import { useTranslation } from 'react-i18next'

/** Nội dung một văn bản (Điều khoản / Chính sách) */
export function PolicyContent({ id, compact = false }) {
  const { t } = useTranslation()
  const doc = POLICIES[id]
  return (
    <article className="text-[15px] leading-relaxed">
      {!compact && <h1 className="font-display text-4xl font-medium tracking-tight sm:text-5xl">{doc.title}</h1>}
      <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{t('Cập nhật lần cuối:')} {doc.updated}</p>
      <p className="mt-4">{doc.intro}</p>
      {doc.sections.map((s) => (
        <section key={s.heading} className="mt-6">
          <h2 className="font-display text-xl font-medium">{s.heading}</h2>
          {s.paragraphs?.map((p) => (
            <p key={p.slice(0, 30)} className="mt-2">
              {p}
            </p>
          ))}
          {s.list && (
            <ul className="mt-2 list-disc space-y-1.5 pl-5 marker:text-accent">
              {s.list.map((li) => (
                <li key={li.slice(0, 30)}>{li}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </article>
  )
}

/** Hộp xem văn bản đè lên modal đăng nhập — đóng lại là quay về form, không mất dữ liệu đã nhập */
export function PolicyDialog({ id, onClose }) {
  const { t } = useTranslation()
  useEscapeKey(onClose, !!id)
  if (!id) return null
  const doc = POLICIES[id]
  return (
    <div className="fixed inset-0 z-[75] flex items-end justify-center sm:items-center sm:p-4">
      <div onClick={onClose} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={doc.title} className="relative flex max-h-[92dvh] w-full animate-pop flex-col overflow-hidden rounded-t-sm border border-line bg-surface sm:max-w-2xl sm:rounded-sm">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-ink px-5 py-4 text-bg">
          <h2 className="font-display text-xl font-medium text-bg sm:text-2xl">{doc.title}</h2>
          <button type="button" aria-label={t('Đóng')} onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-full border border-bg/40 hover:border-bg hover:text-white">
            <X className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5 sm:px-7">
          <PolicyContent id={id} compact />
        </div>
        <div className="flex shrink-0 justify-end border-t border-line px-5 py-3">
          <Button variant="accent" onClick={onClose}>
            {t('Tôi đã hiểu')}
          </Button>
        </div>
      </div>
    </div>
  )
}
