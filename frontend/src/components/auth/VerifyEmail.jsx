import { useState } from 'react'
import { MailWarning, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { CodeStep } from '@/components/common/MoneyCode'
import { useToast } from '@/components/common/Toast'
import EventFormDialog from '@/components/event/EventFormDialog'
import { useAuth } from '@/context/AuthProvider'
import { api } from '@/services/api'

const post = (body) => api('/auth/verify-email', { method: 'POST', body })

/**
 * Xác minh email: start() gửi mã rồi mở hộp nhập mã. dialog phải đặt NGOÀI mọi <form> (bên trong nó là một form).
 * onDone() sau khi xác minh xong.
 */
export function useVerifyEmail(onDone) {
  const { t } = useTranslation()
  const toast = useToast()
  const { user, updateUser } = useAuth()
  const [sent, setSent] = useState(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const ask = async (onError) => {
    setBusy(true)
    try {
      const { codeSent } = await post({})
      setSent({ ...codeSent, at: Date.now() })
      setCode('')
      setError('')
    } catch (err) {
      onError(err.message)
    } finally {
      setBusy(false)
    }
  }
  const dialog = sent && (
    <EventFormDialog
      title={t('Xác minh email')}
      event={{ title: user?.email }}
      ready={code.length === 6}
      submitLabel={t('Xác nhận')}
      onSubmit={async () => {
        await post({ code })
        updateUser({ ...user, emailVerified: true })
        toast(t('Đã xác minh email'))
        onDone?.()
      }}
      onClose={() => setSent(null)}
    >
      <CodeStep sent={sent} code={code} onCode={(v) => { setCode(v); setError('') }} error={error} busy={busy} onResend={() => ask(setError)} />
    </EventFormDialog>
  )
  return { start: () => ask(toast), busy, dialog }
}

/** Dòng nhắc xác minh email ở trang Vé của tôi. Bấm tắt thì thôi nhắc cho đúng địa chỉ đó trên máy này */
export default function VerifyEmailNotice() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const key = `tn-email-${user?.id}`
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null // trình duyệt chặn lưu trữ
    }
  })
  const { start, busy, dialog } = useVerifyEmail()
  if (!user?.email || user.emailVerified !== false || hidden === user.email) return null
  const hide = () => {
    setHidden(user.email)
    try {
      localStorage.setItem(key, user.email)
    } catch {
      // không lưu được thì chỉ tắt tới lần mở trang sau
    }
  }
  return (
    <>
      <div role="note" className="mb-4 flex items-start gap-3 rounded-sm border border-line bg-surface py-2 pl-4 pr-2 text-sm">
        <MailWarning aria-hidden className="mt-2.5 size-5 shrink-0 text-accent" />
        <p className="min-w-0 flex-1 py-2.5">
          <span className="break-words">{t('Email {{email}} chưa được xác minh. Vé và thông báo gửi tới email này, bạn kiểm tra giúp nhé.', { email: user.email })}</span>{' '}
          <button type="button" disabled={busy} onClick={start} className="font-semibold text-accent underline underline-offset-4 disabled:text-muted">
            {busy ? t('Đang gửi…') : t('Xác minh ngay')}
          </button>
        </p>
        <button type="button" aria-label={t('Tắt lời nhắc')} onClick={hide} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-line/60">
          <X className="size-4" />
        </button>
      </div>
      {dialog}
    </>
  )
}
