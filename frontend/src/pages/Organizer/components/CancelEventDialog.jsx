import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import Button from '@/components/common/Button'

const ENDPOINT = {
  organizer: (id) => ({ path: `/organizer/events/${id}`, method: 'DELETE' }),
  admin: (id) => ({ path: `/admin/events/${id}/cancel`, method: 'POST' }), // Task D4
}

/**
 * Xác nhận huỷ sự kiện: cho biết số đơn / số tiền sẽ hoàn, bắt nhập lý do khi đã có đơn (Admin: luôn bắt buộc),
 * phải gõ lại đúng tên sự kiện mới bật nút. onDone(kết quả API) khi thành công.
 */
export default function CancelEventDialog({ event, detail, scope = 'organizer', onDone, onClose }) {
  const orders = detail?.money?.orders ?? 0
  const amount = detail?.money?.revenue ?? 0
  const unit = detail?.money?.unit || 'đơn'
  const needReason = scope === 'admin' || orders > 0
  const [reason, setReason] = useState('')
  const [typed, setTyped] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const first = useRef(null)

  useEffect(() => {
    first.current?.focus()
    const onKey = (e) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const ready = typed.trim() === event.title.trim() && (!needReason || reason.trim().length >= 5) && !busy

  const submit = async (e) => {
    e.preventDefault()
    if (!ready) return
    setBusy(true)
    setError('')
    try {
      const { path, method } = ENDPOINT[scope](event.id)
      onDone(await api(path, { method, body: { reason: reason.trim() } }))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={`Huỷ “${event.title}”`}
        onSubmit={submit}
        className="w-full max-w-lg space-y-4 rounded-sm border border-line bg-surface p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-2xl font-medium">
            <AlertTriangle className="size-6 text-danger" /> {scope === 'admin' ? 'Gỡ sự kiện' : 'Huỷ sự kiện'}
          </h2>
          <button type="button" aria-label="Đóng" onClick={onClose} disabled={busy} className="grid size-8 place-items-center rounded-full hover:bg-ink/10">
            <X className="size-4" />
          </button>
        </div>

        <p className="text-sm">
          <b>{event.title}</b>
        </p>
        {orders > 0 ? (
          <p className="rounded-sm border border-danger bg-danger/10 px-3 py-2.5 text-sm">
            Sự kiện sẽ ngừng bán và biến mất khỏi trang khách. <b>{orders} {unit}</b> đã thanh toán sẽ được hoàn tổng cộng{' '}
            <b>{formatVND(amount)}</b>. Không thể hoàn tác.
          </p>
        ) : (
          <p className="rounded-sm border border-line bg-bg px-3 py-2.5 text-sm">
            {scope === 'admin'
              ? 'Sự kiện chưa có đơn đã thanh toán. Sự kiện sẽ bị gỡ khỏi sàn (giữ lại hồ sơ).'
              : 'Sự kiện chưa có đơn nào — sẽ bị xoá hẳn khỏi hệ thống. Không thể hoàn tác.'}
          </p>
        )}

        {needReason && (
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold">Lý do huỷ</span>
            <textarea
              ref={first}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              placeholder="Khách sẽ thấy lý do này trên vé của họ (5–300 ký tự)"
              className="h-24 w-full rounded-sm border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
            />
          </label>
        )}
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">Gõ lại tên sự kiện để xác nhận</span>
          <input
            ref={needReason ? undefined : first}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            className="h-11 w-full rounded-sm border border-line bg-white px-3 text-sm outline-none focus:border-accent"
          />
        </label>

        {error && (
          <p role="alert" className="rounded-sm border border-danger bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="light" onClick={onClose} disabled={busy}>
            Giữ lại
          </Button>
          <Button type="submit" variant="danger" disabled={!ready}>
            {busy ? (scope === 'admin' ? 'Đang gỡ…' : 'Đang huỷ…') : scope === 'admin' ? 'Gỡ sự kiện' : 'Huỷ sự kiện'}
          </Button>
        </div>
      </form>
    </div>
  )
}
