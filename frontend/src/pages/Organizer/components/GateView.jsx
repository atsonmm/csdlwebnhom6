import { useCallback, useRef, useState } from 'react'
import { AlertTriangle, Camera, CameraOff, CheckCircle2, Clock, XCircle } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { useCheckinFeed } from '@/hooks/useCheckinFeed'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { api } from '@/services/api'
import { cn } from '@/utils/utils'
import { Panel, Progress } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import QrScanner from './QrScanner'

const HISTORY = 10
const pad = (n) => String(n).padStart(2, '0')
const hhmm = (iso) => {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const LOOK = {
  'checked-in': { tone: 'border-ok bg-ok/10 text-ok', Icon: CheckCircle2, title: () => 'HỢP LỆ' },
  already: { tone: 'border-[#a87400] bg-[#a87400]/10 text-[#7a5500]', Icon: Clock, title: (t) => `ĐÃ SOÁT LÚC ${hhmm(t.checkedInAt)}` },
  error: { tone: 'border-danger bg-danger/10 text-danger', Icon: XCircle, title: () => 'KHÔNG HỢP LỆ' },
}

/** Thẻ kết quả lần soát gần nhất */
function ResultCard({ scan }) {
  const look = LOOK[scan.kind]
  const t = scan.ticket
  return (
    <div role="status" className={cn('rounded-sm border p-5', look.tone)}>
      <p className="flex items-center gap-2 font-display text-3xl font-medium">
        <look.Icon className="size-8 shrink-0" />
        {look.title(t)}
      </p>
      {scan.kind === 'error' ? (
        <p className="mt-2 font-semibold">{scan.message}</p>
      ) : (
        <div className="mt-3 space-y-1 text-ink">
          <p className="tabular-nums text-sm font-semibold">{t.code}</p>
          <p className="text-lg font-bold">
            {t.tierName}
            {t.seat && <span> · {t.seat}</span>}
          </p>
          <p className="text-sm">
            {t.buyerName} · đơn {t.orderId}
          </p>
          <p className="text-sm text-muted">{t.eventTitle}</p>
        </div>
      )}
      {scan.showToday === false && (
        <p className="mt-3 flex items-center gap-2 rounded-sm border border-[#a87400] bg-surface px-3 py-2 text-sm font-bold text-[#7a5500]">
          <AlertTriangle className="size-4" /> Vé không phải suất hôm nay
        </p>
      )}
    </div>
  )
}

/** Soát vé tại cổng: nhập tay / máy quét (gõ + Enter) / camera; một mã đang gửi thì bỏ qua mã quét trùng */
export default function GateView() {
  // Điện thoại / máy tính bảng dọc: sang màn hình soát vé toàn màn hình (một tay, camera tự bật). Từ 1024px giữ bố cục hai cột.
  const desktop = useMediaQuery('(min-width: 1024px)', true)
  const feed = useCheckinFeed() // lượt soát đã lưu trên máy chủ (cả vé soát bằng điện thoại), tự cập nhật
  const [code, setCode] = useState('')
  const [camera, setCamera] = useState(false)
  const [last, setLast] = useState(null)
  const [history, setHistory] = useState([])
  const [progress, setProgress] = useState(null)
  const pending = useRef(null) // mã đang chờ máy chủ trả lời
  const input = useRef(null)

  const submit = useCallback(async (raw) => {
    const value = raw.trim()
    if (!value || pending.current === value.toUpperCase()) return
    pending.current = value.toUpperCase()
    let scan
    try {
      const r = await api('/organizer/checkin', { method: 'POST', body: { code: value } })
      scan = { kind: r.result, ticket: r.ticket, showToday: r.showToday }
      setProgress(r.progress)
    } catch (err) {
      scan = { kind: 'error', message: err.message, ticket: { code: value.toUpperCase() } }
    } finally {
      pending.current = null
    }
    const entry = { ...scan, at: new Date(), id: `${Date.now()}-${Math.random()}` }
    setLast(entry)
    setHistory((h) => [entry, ...h].slice(0, HISTORY))
    setCode('')
    input.current?.focus()
    feed.reload()
  }, [feed.reload])

  if (!desktop) return <Navigate to="/ban-to-chuc/soat-ve" replace />
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-6">
        <Panel title="Soát vé" action={<Button as={Link} to="/ban-to-chuc/soat-ve" variant="light" size="sm">Toàn màn hình</Button>}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit(code)
            }}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <input
              ref={input}
              autoFocus
              aria-label="Mã vé"
              placeholder="Quét hoặc gõ mã vé, vd. K7QF-29XM"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              className="h-14 flex-1 rounded-sm border border-line bg-surface px-4 text-xl font-semibold uppercase tracking-[0.1em] outline-none focus:border-accent"
            />
            <Button type="submit" variant="dark" size="lg">
              Soát vé
            </Button>
          </form>
          {progress && (
            <div className="mt-5">
              <div className="mb-1.5 flex justify-between text-sm font-semibold">
                <span>Tiến độ suất này</span>
                <span className="tabular-nums">
                  {progress.checkedIn}/{progress.total} vé đã soát
                </span>
              </div>
              <Progress value={progress.total ? (progress.checkedIn / progress.total) * 100 : 0} barClass="bg-ok" />
            </div>
          )}
        </Panel>
        {last && <ResultCard key={last.id} scan={last} />}
      </div>

      <div className="space-y-6">
        <Panel
          title="Camera"
          action={
            <Button variant="light" size="sm" onClick={() => setCamera((v) => !v)}>
              {camera ? <CameraOff className="size-4" /> : <Camera className="size-4" />}
              {camera ? 'Tắt camera' : 'Bật camera'}
            </Button>
          }
        >
          {camera ? <QrScanner onCode={submit} /> : <p className="text-sm text-muted">Bật camera để quét mã QR trên vé điện tử của khách.</p>}
        </Panel>
        <Panel title="Tiến độ theo suất">
          {feed.shows.length === 0 ? (
            <p className="text-sm text-muted">{feed.error ? `Không tải được từ máy chủ: ${feed.error}` : 'Chưa có suất nào đang / sắp diễn hoặc vừa soát vé.'}</p>
          ) : (
            <ul aria-label="Tiến độ theo suất" className="space-y-4">
              {feed.shows.map((s) => (
                <li key={`${s.eventId}-${s.showId}`}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-semibold">{s.eventTitle}</span>
                    <span className="shrink-0 tabular-nums font-semibold">
                      {s.checkedIn}/{s.total} vé
                    </span>
                  </div>
                  <Progress value={s.total ? (s.checkedIn / s.total) * 100 : 0} barClass="bg-ok" className="mt-1.5" />
                  <p className="mt-1 text-xs text-muted">
                    Suất {hhmm(s.startsAt)} · {s.lastCheckedInAt ? `soát gần nhất lúc ${hhmm(s.lastCheckedInAt)}` : 'chưa soát vé nào'}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Vé đã soát (mọi thiết bị)">
          {feed.items.length === 0 ? (
            <p className="text-sm text-muted">Chưa có vé nào được soát. Vé soát bằng điện thoại ở cổng sẽ hiện ở đây trong vài giây.</p>
          ) : (
            <ul aria-label="Vé đã soát (mọi thiết bị)" className="divide-y divide-line">
              {feed.items.map((i) => (
                <li key={i.code} className="py-2.5 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="tabular-nums font-semibold">{i.code}</span>
                    <span className="text-xs font-semibold text-ok">{hhmm(i.checkedInAt)}</span>
                  </div>
                  <p className="text-xs text-muted">
                    {i.tierName}
                    {i.seat && ` · ${i.seat}`} · {i.buyerName}
                  </p>
                  <p className="truncate text-xs text-muted">{i.eventTitle}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>        <Panel title="Lượt soát trong phiên này">
          {history.length === 0 ? (
            <p className="text-sm text-muted">Chưa soát vé nào trong phiên này.</p>
          ) : (
            <ul aria-label="Lượt soát gần đây" className="divide-y divide-ink/15">
              {history.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="tabular-nums font-semibold">{h.ticket.code}</span>
                  <span className={cn('text-xs font-bold', h.kind === 'checked-in' ? 'text-ok' : h.kind === 'already' ? 'text-[#7a5500]' : 'text-danger')}>
                    {h.kind === 'checked-in' ? 'Hợp lệ' : h.kind === 'already' ? 'Đã soát' : 'Lỗi'} · {hhmm(h.at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
