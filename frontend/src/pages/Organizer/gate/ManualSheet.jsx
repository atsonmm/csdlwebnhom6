import { useEffect, useState } from 'react'
import { X } from 'lucide-react'

/** Bảng trượt từ dưới lên để nhập mã vé bằng tay (không tự bật bàn phím khi mở trang) */
export default function ManualSheet({ open, onSubmit, onClose }) {
  const [code, setCode] = useState('')

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  const submit = (e) => {
    e.preventDefault()
    const value = code.trim()
    if (!value) return
    onSubmit(value)
    setCode('')
    onClose()
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end" role="dialog" aria-modal="true" aria-label="Nhập mã vé">
      <div onClick={onClose} className="absolute inset-0 bg-black/60" />
      <form onSubmit={submit} className="pb-safe relative w-full animate-pop rounded-t-lg bg-surface p-5 text-ink shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-2xl font-medium">Nhập mã vé</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="grid size-11 place-items-center rounded-sm border border-line">
            <X className="size-5" />
          </button>
        </div>
        <input
          autoFocus
          aria-label="Mã vé"
          inputMode="text"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          autoComplete="off"
          placeholder="VD: K7QF-29XM"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="h-14 w-full rounded-sm border border-line bg-white px-4 text-xl font-semibold uppercase tracking-[0.1em] outline-none focus:border-accent"
        />
        <button type="submit" className="mt-3 h-14 w-full rounded-sm bg-accent text-lg font-semibold text-white hover:bg-accent-hover">
          Soát vé
        </button>
      </form>
    </div>
  )
}