import { useEffect, useRef, useState } from 'react'

const MESSAGES = {
  denied: 'Chưa cho phép camera. Vào cài đặt trình duyệt, cho phép camera cho trang này rồi tải lại — hoặc bấm "Nhập mã".',
  none: 'Thiết bị không có camera. Hãy nhập mã vé bằng tay.',
  other: 'Không mở được camera — hãy nhập mã vé bằng tay.',
}

/** Phân loại lỗi mở camera để báo đúng cách khắc phục */
function errorKind(err) {
  const text = `${err?.name ?? ''} ${err?.message ?? ''} ${typeof err === 'string' ? err : ''}`
  if (/NotAllowed|Permission|denied/i.test(text)) return 'denied'
  if (/NotFound|no camera|not found/i.test(text)) return 'none'
  return 'other'
}

/**
 * Camera quét QR (bọc thư viện qr-scanner, nạp động để không nặng trang khác).
 * onCode(text) mỗi lần đọc được mã; paused=true → tạm dừng; facing = camera ưu tiên ('environment' = camera sau).
 * onReady({ scanner, hasFlash, cameras }) khi camera đã chạy (để điều khiển đèn pin / đổi camera).
 */
export default function QrScanner({ onCode, paused = false, facing = 'environment', maxScansPerSecond = 8, onReady, onError, className, errorClassName }) {
  const video = useRef(null)
  const scanner = useRef(null)
  const handler = useRef(onCode)
  const ready = useRef(onReady)
  const failed = useRef(onError)
  const [error, setError] = useState('')

  useEffect(() => {
    handler.current = onCode
    ready.current = onReady
    failed.current = onError
  }, [onCode, onReady, onError])

  useEffect(() => {
    let alive = true
    import('qr-scanner')
      .then(async ({ default: Scanner }) => {
        if (!alive) return
        if (!(await Scanner.hasCamera())) throw new Error('no camera')
        const s = new Scanner(video.current, (r) => handler.current(r.data), {
          returnDetailedScanResult: true,
          highlightScanRegion: false,
          highlightCodeOutline: false,
          preferredCamera: facing,
          maxScansPerSecond,
        })
        scanner.current = s
        await s.start()
        if (!alive) {
          s.destroy()
          return
        }
        const [hasFlash, cameras] = await Promise.all([s.hasFlash().catch(() => false), Scanner.listCameras(false).catch(() => [])])
        if (alive) ready.current?.({ scanner: s, hasFlash, cameras })
      })
      .catch((err) => {
        if (!alive) return
        const message = MESSAGES[errorKind(err)]
        setError(message)
        failed.current?.(message)
      })
    return () => {
      alive = false
      scanner.current?.destroy()
      scanner.current = null
    }
    // facing chỉ là camera ban đầu; đổi camera khi đang chạy dùng scanner.setCamera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const s = scanner.current
    if (!s) return
    if (paused) s.pause()
    else s.start().catch(() => {})
  }, [paused])

  if (error) return <p role="alert" className={errorClassName || 'rounded-sm border border-dashed border-line bg-surface p-6 text-center text-sm text-ink-2'}>{error}</p>
  return <video ref={video} muted playsInline aria-label="Camera quét mã QR" className={className || 'aspect-square w-full rounded-sm border border-line bg-ink object-cover'} />
}