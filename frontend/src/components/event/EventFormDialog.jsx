import { useCallback, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import Button from '@/components/common/Button'
import { useEscapeKey, useLockBodyScroll } from '@/hooks'

/**
 * Hộp gửi biểu mẫu về một sự kiện (hỏi Ban tổ chức, báo cáo, gửi lại vé). onSubmit ném lỗi → hiện câu lỗi, giữ nguyên nội dung đã nhập;
 * xong thì tự đóng. Đang gửi thì không đóng được.
 */
export default function EventFormDialog({ title, event, ready, submitLabel, onSubmit, onClose, children }) {
  const { t } = useTranslation()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pressed = useRef(false) // chỉ đóng khi bấm xuống VÀ nhả ra ở ngoài: kéo chọn chữ ra ngoài không làm mất câu đang gõ
  const close = useCallback(() => !busy && onClose(), [busy, onClose])
  useEscapeKey(close)
  useLockBodyScroll(true)

  const submit = async (e) => {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      await onSubmit()
      onClose()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/50 p-4"
      onMouseDown={(e) => { pressed.current = e.target === e.currentTarget }}
      onClick={(e) => pressed.current && e.target === e.currentTarget && close()}
    >
      <form role="dialog" aria-modal="true" aria-label={title} onSubmit={submit} className="w-full max-w-lg space-y-4 rounded-sm border border-line bg-surface p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-2xl font-medium">{title}</h2>
          <button type="button" aria-label={t('Đóng')} onClick={close} disabled={busy} className="-mr-2 -mt-2 grid size-11 place-items-center rounded-full hover:bg-ink/10">
            <X className="size-4" />
          </button>
        </div>
        <p className="text-sm text-muted">
          {event.organizer && `${event.organizer.name} · `}<b className="text-ink">{event.title}</b>
        </p>
        {children}
        {error && (
          <p role="alert" className="rounded-sm border border-danger bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="light" onClick={close} disabled={busy}>
            {t('Huỷ')}
          </Button>
          <Button type="submit" variant="accent" disabled={!ready || busy}>
            {busy ? t('Đang gửi…') : submitLabel}
          </Button>
        </div>
      </form>
    </div>
  )
}
