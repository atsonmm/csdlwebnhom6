import { useEffect, useId, useState } from 'react'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { getQueueStats, setQueueLimit } from '@/services/queue'

/** Phòng chờ của sự kiện: mức số người mua cùng lúc (đổi được, không phải duyệt lại) và số người đang mua / đang chờ */
export default function QueueLimit({ eventId }) {
  const toast = useToast()
  const id = useId()
  const [stats, setStats] = useState(null)
  const [value, setValue] = useState(null) // null = chưa sửa, hiện mức trên máy chủ
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let alive = true
    const load = () => getQueueStats(eventId).then((s) => alive && setStats(s)).catch(() => {}) // lỗi: giữ số cũ, lượt sau thử lại
    load()
    const timer = setInterval(load, 15000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [eventId])

  if (!stats) return null
  const shown = value ?? String(stats.limit)

  const save = async (e) => {
    e.preventDefault()
    const n = Number(shown)
    if (!shown.trim() || !Number.isInteger(n) || n < 1 || n > 1000) return setError('Từ 1 đến 1000')
    setSaving(true)
    setError('')
    try {
      setStats(await setQueueLimit(eventId, n))
      setValue(null)
      toast('Đã lưu')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form noValidate onSubmit={save} className="rounded-sm border border-line bg-surface p-4 text-sm">
      <label htmlFor={id} className="font-bold">Số người mua cùng lúc</label>
      <p className="mt-1 text-muted">Đủ số này thì khách đến sau vào phòng chờ và tự được vào khi tới lượt.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <input id={id} type="number" inputMode="numeric" min="1" max="1000" value={shown} aria-invalid={!!error} aria-describedby={error ? `${id}-loi` : undefined}
          onChange={(e) => setValue(e.target.value)} className="h-10 w-24 rounded-sm border border-line bg-bg px-3 tabular-nums outline-none focus:border-ink" />
        <Button type="submit" variant="light" size="sm" disabled={saving}>Lưu</Button>
        <span className="tabular-nums text-muted">Đang mua: {stats.active} · Đang chờ: {stats.waiting}</span>
      </div>
      {error && <p id={`${id}-loi`} role="alert" className="mt-2 font-semibold text-danger">{error}</p>}
    </form>
  )
}
