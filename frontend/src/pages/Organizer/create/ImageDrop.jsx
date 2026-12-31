import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { upload } from '@/services/api'
import { IMAGE_TYPES, fileFrom, prepareImage } from '@/utils/imageFile'
import { cn } from '@/utils/utils'

/**
 * Ô upload ảnh (poster 720×958 / banner 1280×720): bấm, kéo-thả, hoặc đưa chuột vào rồi Ctrl+V → POST /api/organizer/upload → URL của máy chủ.
 * Kiểm tra trước ở trình duyệt (loại, đọc được); ảnh quá 2 MB tự thu nhỏ; máy chủ kiểm tra lại.
 */
export default function ImageDrop({ kind, label, size, aspect, fit = 'cover', value, onChange, disabled, className }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)

  const send = async (file) => {
    if (!file || busy) return
    setError('')
    setBusy(true)
    try {
      const { url } = await upload(`/organizer/upload?kind=${kind}`, await prepareImage(file))
      onChange(url)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  // Dán ảnh: nhận khi chuột đang ở trên ô này hoặc ô này đang được chọn. Ô chữ đã xử lý lần dán thì thôi
  const box = useRef(null)
  const sendRef = useRef(send)
  useEffect(() => {
    sendRef.current = send
  })
  useEffect(() => {
    if (disabled) return
    const paste = (e) => {
      const el = box.current
      if (e.defaultPrevented || !el || !(el.matches(':hover') || el.contains(document.activeElement))) return
      const file = fileFrom(e.clipboardData)
      if (!file) return
      e.preventDefault()
      sendRef.current(file)
    }
    document.addEventListener('paste', paste)
    return () => document.removeEventListener('paste', paste)
  }, [disabled])

  return (
    <div ref={box} className={className}>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          if (!disabled) send(e.dataTransfer.files?.[0])
        }}
        className={cn(
          'relative overflow-hidden rounded-sm border border-dashed border-line bg-line/40 transition',
          over && 'border-solid bg-accent/40',
        )}
        style={{ aspectRatio: aspect }}
      >
        {value ? (
          <img src={value} alt={label} className={cn('absolute inset-0 size-full', fit === 'contain' ? 'object-contain' : 'object-cover')} />
        ) : (
          <button
            type="button"
            disabled={disabled || busy}
            onClick={() => input.current?.click()}
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center"
          >
            <ImagePlus className="size-9 text-danger" />
            <span className="text-sm font-bold">{label}</span>
            <span className="tabular-nums text-xs font-semibold">({size})</span>
            <span className="text-xs text-muted">Bấm, kéo ảnh vào đây hoặc dán (Ctrl+V) · JPG, PNG, WebP</span>
          </button>
        )}
        {busy && (
          <div className="absolute inset-0 grid place-items-center bg-ink/50">
            <Loader2 className="size-8 animate-spin text-accent" />
          </div>
        )}
        {value && !disabled && (
          <div className="absolute bottom-2 right-2 flex gap-2">
            <button type="button" onClick={() => input.current?.click()} className="press rounded-sm border border-line bg-surface px-2.5 py-1 text-xs font-bold">
              Đổi ảnh
            </button>
            <button type="button" aria-label={`Xoá ${label}`} onClick={() => onChange(null)} className="press grid size-7 place-items-center rounded-sm border border-line bg-surface hover:bg-danger hover:text-bg">
              <Trash2 className="size-3.5" />
            </button>
          </div>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={IMAGE_TYPES.join(',')}
        aria-label={label}
        className="sr-only"
        disabled={disabled || busy}
        onChange={(e) => send(e.target.files?.[0])}
      />
      {error && <p className="mt-1.5 text-xs font-semibold text-danger">{error}</p>}
    </div>
  )
}
