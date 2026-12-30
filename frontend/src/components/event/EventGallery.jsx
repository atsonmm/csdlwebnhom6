import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEscapeKey } from '@/hooks'
import { useTranslation } from 'react-i18next'

const round = 'grid size-11 shrink-0 place-items-center rounded-full border border-bg/40 bg-ink/70 text-bg transition hover:bg-bg hover:text-ink'

/** Xem ảnh lớn: phím ← → đổi ảnh, Esc hoặc bấm nền để đóng */
export function ImageViewer({ images, at, onMove, onClose, title }) {
  const { t } = useTranslation()
  const close = useRef(null)
  useEscapeKey(onClose, true)
  useEffect(() => {
    const opener = document.activeElement
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    close.current?.focus()
    return () => {
      document.body.style.overflow = overflow
      opener?.focus?.()
    }
  }, [])
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') onMove(-1)
      if (e.key === 'ArrowRight') onMove(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onMove])

  return (
    <div role="dialog" aria-modal="true" aria-label={t('Hình ảnh {{title}}', { title })} className="fixed inset-0 z-[80] flex flex-col bg-ink/95 text-bg">
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-sm font-semibold tabular-nums" aria-live="polite">
          {images.length > 1 && `${at + 1} / ${images.length}`}
        </span>
        <button ref={close} type="button" aria-label={t('Đóng')} onClick={onClose} className={round}>
          <X className="size-5" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center px-4 sm:px-20" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <img src={images[at]} alt={images.length > 1 ? `${title} (${at + 1}/${images.length})` : title} className="max-h-full max-w-full rounded-sm object-contain" />
      </div>
      <div className={images.length > 1 ? 'flex justify-center gap-4 py-4' : 'h-14'}>
        {images.length > 1 && (
          <>
            <button type="button" aria-label={t('Ảnh trước')} onClick={() => onMove(-1)} className={round}>
              <ChevronLeft className="size-5" />
            </button>
            <button type="button" aria-label={t('Ảnh sau')} onClick={() => onMove(1)} className={round}>
              <ChevronRight className="size-5" />
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/** Lưới ảnh của sự kiện có nhiều ảnh; bấm một ảnh để xem lớn */
export default function EventGallery({ images, title }) {
  const { t } = useTranslation()
  const [at, setAt] = useState(null)
  const move = (d) => setAt((i) => (i + d + images.length) % images.length)
  return (
    <>
      <ul className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 sm:gap-3 sm:p-5">
        {images.map((src, i) => (
          <li key={src}>
            <button type="button" onClick={() => setAt(i)} aria-label={t('Xem ảnh {{n}}', { n: i + 1 })} className="group block w-full overflow-hidden rounded-sm border border-line">
              <img src={src} alt={`${title} (${i + 1}/${images.length})`} loading="lazy" className="aspect-[3/4] w-full object-cover object-top transition-transform duration-300 group-hover:scale-105" />
            </button>
          </li>
        ))}
      </ul>
      {at !== null && <ImageViewer images={images} at={at} onMove={move} onClose={() => setAt(null)} title={title} />}
    </>
  )
}
