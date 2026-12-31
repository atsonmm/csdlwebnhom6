import { useCallback, useState } from 'react'
import { Flag } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useToast } from '@/components/common/Toast'
import { REPORT_REASONS } from '@/constants/eventReports'
import { useAuth } from '@/context/AuthProvider'
import { api } from '@/services/api'
import EventFormDialog from './EventFormDialog'

const OTHER_MIN = 10
const MAX = 1000

function ReportDialog({ event, onSent, onClose }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [detail, setDetail] = useState('')
  const needDetail = reason === 'other'

  const send = async () => {
    await api(`/events/${encodeURIComponent(event.slug)}/report`, { method: 'POST', body: { reason, detail: detail.trim() } })
    toast(t('Đã gửi báo cáo. Cảm ơn bạn, TicketNow sẽ kiểm tra'))
    onSent()
  }

  return (
    <EventFormDialog
      title={t('Báo cáo sự kiện')}
      event={event}
      ready={Boolean(reason) && (!needDetail || detail.trim().length >= OTHER_MIN)}
      submitLabel={t('Gửi báo cáo')}
      onSubmit={send}
      onClose={onClose}
    >
      <fieldset>
        <legend className="mb-1.5 text-sm font-bold">{t('Lý do báo cáo')}</legend>
        {REPORT_REASONS.map((r) => (
          <label key={r.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm md:min-h-9">
            <input type="radio" name="report-reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} className="size-4 accent-accent" />
            {t(r.label)}
          </label>
        ))}
      </fieldset>
      <label className="block">
        <span className="mb-1.5 block text-sm font-bold">{needDetail ? t('Mô tả vấn đề (ít nhất 10 ký tự)') : t('Mô tả thêm (không bắt buộc)')}</span>
        <textarea
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          maxLength={MAX}
          className="h-24 w-full rounded-sm border border-line bg-white px-3 py-2 text-base outline-none focus:border-accent md:text-sm"
        />
      </label>
      <p className="text-xs text-muted">{t('Chỉ TicketNow thấy báo cáo này. Ban tổ chức không biết ai đã gửi.')}</p>
    </EventFormDialog>
  )
}

/** Dòng "Báo cáo sự kiện" cuối khu Ban tổ chức; cần đăng nhập, mỗi tài khoản một lần (máy chủ chặn lần sau) */
export default function ReportEvent({ event }) {
  const { t } = useTranslation()
  const { requireAuth } = useAuth()
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  return (
    <>
      <button
        type="button"
        disabled={sent}
        onClick={() => requireAuth(() => setOpen(true))}
        className="inline-flex min-h-11 items-center gap-1.5 text-xs text-muted underline-offset-2 enabled:hover:text-danger enabled:hover:underline"
      >
        <Flag className="size-3.5" aria-hidden /> {sent ? t('Đã gửi báo cáo') : t('Báo cáo sự kiện')}
      </button>
      {open && <ReportDialog event={event} onSent={() => setSent(true)} onClose={close} />}
    </>
  )
}
