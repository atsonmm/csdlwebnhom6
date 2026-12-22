import { useCallback, useState } from 'react'
import { History, Keyboard, WifiOff, X } from 'lucide-react'
import { cn } from '@/utils/utils'
import { useCheckinFeed } from '@/hooks/useCheckinFeed'
import { useGateFeedback } from '@/hooks/useGateFeedback'
import { useGateScan } from '@/hooks/useGateScan'
import { useOnline } from '@/hooks/useOnline'
import { useWakeLock } from '@/hooks/useWakeLock'
import GateCamera from '../components/GateCamera'
import GateHeader from './GateHeader'
import ManualSheet from './ManualSheet'
import ResultSheet from './ResultSheet'

const pad = (n) => String(n).padStart(2, '0')
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

/**
 * Soát vé tại cổng bằng điện thoại — toàn màn hình, một tay: camera tự bật và quét liên tục, kết quả phủ trên camera,
 * nút "Nhập mã" và "Lịch sử" ở đáy (chừa vùng an toàn), giữ màn hình sáng, rung + âm báo, cảnh báo khi mất mạng.
 */
export default function GateScreen({ exitTo = '/ban-to-chuc' }) {
  const online = useOnline()
  const feedback = useGateFeedback()
  const feed = useCheckinFeed()
  const gate = useGateScan({
    onResult: (entry) => {
      feedback.play(entry.kind)
      feed.reload()
    },
  })
  useWakeLock(true)
  const [manual, setManual] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const { scan, dismiss, last, history, progress } = gate

  // Tiến độ ban đầu (trước khi quét vé nào) lấy từ máy chủ: suất vừa có lượt soát gần nhất / suất đang diễn đầu tiên
  const first = feed.shows[0]
  const shownProgress = first ? { checkedIn: first.checkedIn, total: first.total } : null
  const onCode = useCallback((code) => scan(code), [scan])
  const onManual = useCallback((code) => scan(code, { manual: true }), [scan])

  return (
    <div className="no-overscroll flex min-h-dvh flex-col bg-dark text-bg">
      <GateHeader
        title={last?.ticket?.eventTitle}
        progress={progress ?? shownProgress}
        feedbackEnabled={feedback.enabled}
        onToggleFeedback={() => feedback.setEnabled(!feedback.enabled)}
        exitTo={exitTo}
      />

      {!online && (
        <p role="alert" className="flex items-center gap-2 bg-danger px-4 py-2.5 text-sm font-semibold text-white">
          <WifiOff aria-hidden className="size-4 shrink-0" /> Mất kết nối — chưa soát được. Kiểm tra mạng rồi quét lại.
        </p>
      )}

      <div className="relative flex-1">
        <GateCamera onCode={onCode} paused={manual || (last != null && last.kind !== 'checked-in')} className="absolute inset-0" />
        {last && <ResultSheet scan={last} onDismiss={dismiss} />}
      </div>

      <div className="pb-safe grid grid-cols-2 gap-3 bg-dark px-4 pt-3">
        <button
          type="button"
          onClick={() => setManual(true)}
          disabled={!online}
          className="flex h-14 items-center justify-center gap-2 rounded-sm bg-bg text-base font-semibold text-ink disabled:opacity-40"
        >
          <Keyboard aria-hidden className="size-5" /> Nhập mã
        </button>
        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          className="flex h-14 items-center justify-center gap-2 rounded-sm border border-bg/40 text-base font-semibold"
        >
          <History aria-hidden className="size-5" /> Lịch sử ({Math.max(feed.items.length, history.length)})
        </button>
      </div>

      <ManualSheet open={manual} onSubmit={onManual} onClose={() => setManual(false)} />

      {historyOpen && (
        <div className="fixed inset-0 z-40 flex items-end" role="dialog" aria-modal="true" aria-label="Lượt soát gần đây">
          <div onClick={() => setHistoryOpen(false)} className="absolute inset-0 bg-black/60" />
          <div className="pb-safe relative max-h-[70dvh] w-full overflow-y-auto rounded-t-lg bg-surface p-5 text-ink">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-display text-2xl font-medium">Lượt soát gần đây</h2>
              <button type="button" onClick={() => setHistoryOpen(false)} aria-label="Đóng" className="grid size-11 place-items-center rounded-sm border border-line">
                <X className="size-5" />
              </button>
            </div>
            {feed.items.length === 0 && history.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">Chưa soát vé nào.</p>
            ) : feed.items.length > 0 ? (
              <ul aria-label="Vé đã soát (mọi thiết bị)" className="divide-y divide-line">
                {feed.items.map((i) => (
                  <li key={i.code} className="py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="tabular-nums font-semibold">{i.code}</span>
                      <span className="text-sm font-semibold text-ok">{hhmm(new Date(i.checkedInAt))}</span>
                    </div>
                    <p className="text-sm text-muted">
                      {i.tierName}
                      {i.seat && ` · ${i.seat}`} · {i.buyerName}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="divide-y divide-line">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 py-3">
                    <span className="tabular-nums font-semibold">{h.ticket?.code}</span>
                    <span className={cn('text-sm font-semibold', h.kind === 'checked-in' ? 'text-ok' : h.kind === 'already' ? 'text-[#7a5500]' : 'text-danger')}>
                      {h.kind === 'checked-in' ? 'Hợp lệ' : h.kind === 'already' ? 'Đã soát' : 'Lỗi'} · {hhmm(h.at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}          </div>
        </div>
      )}
    </div>
  )
}