import { useCallback, useRef, useState } from 'react'
import { Mail, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { useAuth } from '@/context/AuthProvider'
import { useEscapeKey, useLockBodyScroll } from '@/hooks'
import { api } from '@/services/api'

const MIN = 10
const MAX = 1000

function QuestionDialog({ event, onClose }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const toast = useToast()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pressed = useRef(false) // chỉ đóng khi bấm xuống VÀ nhả ra ở ngoài: kéo chọn chữ ra ngoài không làm mất câu đang gõ
  const close = useCallback(() => !busy && onClose(), [busy, onClose])
  useEscapeKey(close)
  useLockBodyScroll(true)
  const ready = message.trim().length >= MIN && !busy

  const submit = async (e) => {
    e.preventDefault()
    if (!ready) return
    setBusy(true)
    setError('')
    try {
      await api(`/events/${encodeURIComponent(event.slug)}/contact`, { method: 'POST', body: { message: message.trim() } })
      toast(t('Đã gửi câu hỏi. Ban tổ chức sẽ trả lời qua email của bạn'))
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
      <form role="dialog" aria-modal="true" aria-label={t('Hỏi Ban tổ chức')} onSubmit={submit} className="w-full max-w-lg space-y-4 rounded-sm border border-line bg-surface p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-2xl font-medium">{t('Hỏi Ban tổ chức')}</h2>
          <button type="button" aria-label={t('Đóng')} onClick={close} disabled={busy} className="-mr-2 -mt-2 grid size-11 place-items-center rounded-full hover:bg-ink/10">
            <X className="size-4" />
          </button>
        </div>
        <p className="text-sm text-muted">
          {event.organizer.name} · <b className="text-ink">{event.title}</b>
        </p>
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">{t('Câu hỏi của bạn')}</span>
          <textarea
            autoFocus
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={MAX}
            placeholder={t('Ví dụ: chỗ gửi xe, độ tuổi tham gia, giờ mở cửa…')}
            className="h-32 w-full rounded-sm border border-line bg-white px-3 py-2 text-base outline-none focus:border-accent md:text-sm"
          />
          <span className="mt-1 block text-right text-xs tabular-nums text-muted">
            {message.length}/{MAX}
          </span>
        </label>
        <p className="text-xs text-muted">{t('Ban tổ chức sẽ thấy tên và email {{email}} của bạn để trả lời.', { email: user?.email || '' })}</p>
        {error && (
          <p role="alert" className="rounded-sm border border-danger bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="light" onClick={close} disabled={busy}>
            {t('Huỷ')}
          </Button>
          <Button type="submit" variant="accent" disabled={!ready}>
            {busy ? t('Đang gửi…') : t('Gửi câu hỏi')}
          </Button>
        </div>
      </form>
    </div>
  )
}

/** Nút "Liên hệ" trong khu Ban tổ chức: chỉ có khi Ban tổ chức điền email liên hệ cho sự kiện. Máy chủ gửi email giúp, không lộ địa chỉ */
export default function ContactOrganizer({ event, preview = false }) {
  const { t } = useTranslation()
  const { requireAuth } = useAuth()
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  if (!event.canContact) return null
  return (
    <>
      <Button variant="light" size="sm" disabled={preview} onClick={() => requireAuth(() => setOpen(true))}>
        <Mail className="size-4" aria-hidden /> {t('Liên hệ')}
      </Button>
      {open && <QuestionDialog event={event} onClose={close} />}
    </>
  )
}
