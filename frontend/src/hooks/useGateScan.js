import { useCallback, useRef, useState } from 'react'
import { api } from '@/services/api'

const HISTORY = 10

/**
 * Soát vé: gửi mã lên POST /organizer/checkin và giữ kết quả gần nhất, lịch sử 10 lượt, tiến độ suất.
 * - Mã đang chờ máy chủ → bỏ qua.
 * - Mã quét (camera / máy quét) trùng trong `dedupeMs` → bỏ qua (khách vẫn giơ mã trước camera). Nhập tay (`manual`) không bị chặn.
 * last = { id, kind: 'checked-in' | 'already' | 'error', ticket, showToday, message, at }
 */
export function useGateScan({ dedupeMs = 3000, onResult } = {}) {
  const [last, setLast] = useState(null)
  const [history, setHistory] = useState([])
  const [progress, setProgress] = useState(null)
  const [busy, setBusy] = useState(false)
  const pending = useRef(null)
  const recent = useRef(new Map())

  const scan = useCallback(
    async (raw, { manual = false } = {}) => {
      const value = String(raw ?? '').trim()
      if (!value) return null
      const key = value.toUpperCase()
      const now = Date.now()
      if (pending.current === key) return null
      const seen = recent.current.get(key)
      if (!manual && seen !== undefined && now - seen < dedupeMs) return null
      pending.current = key
      recent.current.set(key, now)
      setBusy(true)
      let outcome
      try {
        const r = await api('/organizer/checkin', { method: 'POST', body: { code: value } })
        outcome = { kind: r.result, ticket: r.ticket, showToday: r.showToday }
        setProgress(r.progress)
      } catch (err) {
        outcome = { kind: 'error', message: err.message, ticket: { code: key } }
      } finally {
        pending.current = null
        setBusy(false)
      }
      const entry = { ...outcome, at: new Date(), id: `${now}-${Math.random()}` }
      setLast(entry)
      setHistory((h) => [entry, ...h].slice(0, HISTORY))
      onResult?.(entry)
      return entry
    },
    [dedupeMs, onResult],
  )

  const dismiss = useCallback(() => setLast(null), [])
  return { scan, dismiss, last, history, progress, busy }
}