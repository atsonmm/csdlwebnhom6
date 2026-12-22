import { Volume2, VolumeX, X } from 'lucide-react'
import { Link } from 'react-router-dom'

/** Thanh đầu màn hình soát vé: thoát, tên sự kiện + tiến độ suất, bật/tắt âm & rung */
export default function GateHeader({ title, progress, feedbackEnabled, onToggleFeedback, exitTo }) {
  const pct = progress?.total ? Math.min(100, (progress.checkedIn / progress.total) * 100) : 0
  return (
    <header className="bg-dark px-4 pb-3 pt-3 text-bg pt-safe">
      <div className="flex items-center gap-3">
        <Link to={exitTo} aria-label="Thoát chế độ soát vé" className="grid size-11 shrink-0 place-items-center rounded-sm border border-bg/30 hover:border-bg">
          <X aria-hidden className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-lg font-medium leading-tight">{title || 'Soát vé tại cổng'}</h1>
          <p className="text-sm tabular-nums text-bg/80">{progress ? `${progress.checkedIn}/${progress.total} vé đã soát` : 'Quét mã QR trên vé của khách'}</p>
        </div>
        <button
          type="button"
          onClick={onToggleFeedback}
          aria-pressed={feedbackEnabled}
          aria-label={feedbackEnabled ? 'Tắt âm và rung' : 'Bật âm và rung'}
          className="grid size-11 shrink-0 place-items-center rounded-sm border border-bg/30 hover:border-bg aria-pressed:bg-bg aria-pressed:text-ink"
        >
          {feedbackEnabled ? <Volume2 aria-hidden className="size-5" /> : <VolumeX aria-hidden className="size-5" />}
        </button>
      </div>
      {progress && (
        <div role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.checkedIn} aria-label="Tiến độ soát vé" className="mt-3 h-1.5 overflow-hidden rounded-full bg-bg/20">
          <div className="h-full bg-ok brightness-150" style={{ width: `${pct}%` }} />
        </div>
      )}
    </header>
  )
}