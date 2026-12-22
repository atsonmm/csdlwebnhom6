import { useRef, useState } from 'react'
import { Flashlight, FlashlightOff, SwitchCamera } from 'lucide-react'
import { cn } from '@/utils/utils'
import QrScanner from './QrScanner'

const ctl = 'pointer-events-auto grid h-12 min-w-12 place-items-center gap-1 rounded-full border border-white/40 bg-black/45 px-3 text-white backdrop-blur-sm transition-colors hover:bg-black/65 aria-pressed:bg-white aria-pressed:text-ink'

/**
 * Camera soát vé: video lấp đầy khung, khung ngắm vuông giữa hình, nút Đèn pin / Đổi camera (chỉ hiện khi máy có).
 * Camera sau là mặc định; quét liên tục tối đa 8 lần/giây.
 */
export default function GateCamera({ onCode, paused = false, className }) {
  const scanner = useRef(null)
  const [info, setInfo] = useState({ hasFlash: false, cameras: [] })
  const [flash, setFlash] = useState(false)
  const [camera, setCamera] = useState(0)
  const [failed, setFailed] = useState(false)

  const toggleFlash = async () => {
    try {
      await scanner.current?.toggleFlash()
      setFlash(Boolean(scanner.current?.isFlashOn()))
    } catch {
      setFlash(false)
    }
  }
  const switchCamera = async () => {
    const list = info.cameras
    if (list.length < 2) return
    const next = (camera + 1) % list.length
    try {
      await scanner.current?.setCamera(list[next].id)
      setCamera(next)
      setFlash(false)
    } catch {
      /* giữ camera hiện tại */
    }
  }

  return (
    <div className={cn('overflow-hidden bg-ink', className || 'relative')}>
      <QrScanner
        onCode={onCode}
        paused={paused}
        facing="environment"
        onError={() => setFailed(true)}
        errorClassName="absolute inset-0 grid place-items-center p-8 text-center text-base leading-relaxed text-bg"
        className="size-full min-h-[320px] object-cover"
        onReady={({ scanner: s, hasFlash, cameras }) => {
          scanner.current = s
          setInfo({ hasFlash, cameras })
        }}
      />
      {/* Khung ngắm (ẩn khi không mở được camera) */}
      {!failed && <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="aspect-square w-[68%] max-w-[360px] rounded-sm ring-2 ring-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.38)]" />
      </div>}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-3">
        {info.hasFlash && (
          <button type="button" onClick={toggleFlash} aria-pressed={flash} aria-label="Đèn pin" className={ctl}>
            {flash ? <FlashlightOff aria-hidden className="size-5" /> : <Flashlight aria-hidden className="size-5" />}
          </button>
        )}
        {info.cameras.length > 1 && (
          <button type="button" onClick={switchCamera} aria-label="Đổi camera" className={ctl}>
            <SwitchCamera aria-hidden className="size-5" />
          </button>
        )}
      </div>
    </div>
  )
}