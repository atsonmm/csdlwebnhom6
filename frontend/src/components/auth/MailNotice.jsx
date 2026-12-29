import { MailCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Dòng nhắc ngắn dưới các màn hình vừa gửi email (quên mật khẩu, đặt vé xong) */
export function SpamHint({ className }) {
  const { t } = useTranslation()
  return <p className={`text-xs text-muted ${className || ''}`}>{t('Chưa thấy thư? Bạn ngó thử mục Thư rác (Spam) nhé.')}</p>
}

/** Thẻ nhắc hiện một lần, ngay sau khi tài khoản mới được gửi thư đầu tiên. Không chặn thao tác; ở lại tới khi bấm "Đã hiểu" */
export default function MailNotice({ email, onClose }) {
  const { t } = useTranslation()
  if (!email) return null
  return (
    <div role="status" className="fixed inset-x-4 bottom-20 z-[60] mx-auto max-w-md animate-pop rounded-sm border border-line bg-surface p-4 shadow-lg sm:bottom-6 sm:left-6 sm:right-auto sm:mx-0">
      <div className="flex items-start gap-3">
        <MailCheck className="mt-0.5 size-5 shrink-0 text-ok" aria-hidden />
        <div className="min-w-0 text-sm">
          <p className="font-bold">{t('Thư chào mừng đang trên đường tới bạn')}</p>
          <p className="mt-1 break-words text-muted">
            {t('Vé và thông báo sẽ được gửi tới {{email}}. Thư đầu tiên đôi khi lạc vào mục Thư rác; nếu thấy ở đó, bạn bấm “Không phải thư rác” để những lần sau vé về thẳng hộp thư chính nhé.', { email })}
          </p>
          <button type="button" onClick={onClose} className="mt-2 min-h-11 font-bold text-ok underline-offset-4 hover:underline">{t('Đã hiểu')}</button>
        </div>
      </div>
    </div>
  )
}
