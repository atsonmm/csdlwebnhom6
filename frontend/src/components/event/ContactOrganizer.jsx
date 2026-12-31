import { useCallback, useState } from 'react'
import { Mail } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { useAuth } from '@/context/AuthProvider'
import { api } from '@/services/api'
import EventFormDialog from './EventFormDialog'

const MIN = 10
const MAX = 1000

function QuestionDialog({ event, onClose }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const toast = useToast()
  const [message, setMessage] = useState('')

  const send = async () => {
    await api(`/events/${encodeURIComponent(event.slug)}/contact`, { method: 'POST', body: { message: message.trim() } })
    toast(t('Đã gửi câu hỏi. Ban tổ chức sẽ trả lời qua email của bạn'))
  }

  return (
    <EventFormDialog title={t('Hỏi Ban tổ chức')} event={event} ready={message.trim().length >= MIN} submitLabel={t('Gửi câu hỏi')} onSubmit={send} onClose={onClose}>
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
    </EventFormDialog>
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
