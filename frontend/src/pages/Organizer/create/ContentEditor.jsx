import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, RotateCcw, Trash2, Type, Wand2 } from 'lucide-react'
import { upload } from '@/services/api'
import { fileFrom, prepareImage } from '@/utils/imageFile'
import { cn } from '@/utils/utils'
import ImageDrop from './ImageDrop'
import { MAX_DESCRIPTION, MAX_IMAGES, imageBlock, parseContent, serializeContent, textBlock } from './contentBlocks'
import { DESCRIPTION_TEMPLATE } from './payload'

const btnBase = 'inline-flex h-11 items-center md:h-8 gap-1.5 rounded-sm border px-2.5 text-xs font-semibold transition-colors disabled:opacity-40'
const btn = `${btnBase} border-line bg-surface hover:border-ink disabled:hover:border-line`

/** Nút nhỏ trong thanh công cụ của một khối */
function Tool({ label, onClick, disabled, children }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="grid size-11 place-items-center md:size-8 rounded-sm border border-line bg-surface hover:border-ink disabled:opacity-30 disabled:hover:border-line">
      {children}
    </button>
  )
}

/**
 * Trình soạn "Thông tin sự kiện": người tạo tự do xen kẽ ĐOẠN CHỮ và ẢNH.
 * d.content = khối; mỗi lần đổi, ghi lại d.description (chuỗi gửi máy chủ) và xoá d.introImages (ảnh nằm trong nội dung).
 */
export default function ContentEditor({ d, set, error }) {
  const blocks = d.content
  const [undo, setUndo] = useState(null)
  const total = d.description.length

  const [pasting, setPasting] = useState(false)
  const [pasteError, setPasteError] = useState('')
  // Tải ảnh mất vài giây, trong lúc đó người dùng có thể gõ tiếp → luôn sửa trên bản mới nhất
  const latest = useRef(blocks)
  useEffect(() => {
    latest.current = blocks
  }, [blocks])

  const commit = (next) => set({ content: next, description: serializeContent(next), introImages: [] })
  const patch = (id, change) => commit(latest.current.map((b) => (b.id === id ? { ...b, ...change } : b)))
  const remove = (id) => commit(blocks.length > 1 ? blocks.filter((b) => b.id !== id) : [textBlock('')])
  const move = (i, dir) => {
    const j = i + dir
    if (j < 0 || j >= blocks.length) return
    const next = [...blocks]
    ;[next[i], next[j]] = [next[j], next[i]]
    commit(next)
  }
  const imageCount = blocks.filter((b) => b.type === 'image').length
  const full = imageCount >= MAX_IMAGES
  const add = (block) => commit([...blocks, block])

  /** Dán hoặc thả ảnh vào ô chữ → thêm khối ảnh ngay dưới ô đó */
  const takeImage = async (e, id) => {
    const file = fileFrom(e.clipboardData || e.dataTransfer)
    if (!file) return
    e.preventDefault()
    if (pasting) return
    setPasteError('')
    if (full) return setPasteError(`Đã đủ ${MAX_IMAGES} ảnh, không thể thêm ảnh nữa.`)
    setPasting(true)
    try {
      const { url } = await upload('/organizer/upload?kind=intro', await prepareImage(file))
      const now = latest.current
      const at = now.findIndex((b) => b.id === id)
      const i = at < 0 ? now.length : at + 1
      commit([...now.slice(0, i), imageBlock(url), ...now.slice(i)])
    } catch (err) {
      setPasteError(err.message)
    } finally {
      setPasting(false)
    }
  }

  const useTemplate = () => {
    setUndo(blocks)
    commit(parseContent(DESCRIPTION_TEMPLATE, []))
  }
  const canUndo = undo !== null && d.description === DESCRIPTION_TEMPLATE

  return (
    <div className="sm:col-span-2">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold">
          <span className="text-danger">* </span>
          <span id="mo-ta-label">Thông tin sự kiện</span>
        </span>
        <div className="flex gap-2">
          {canUndo && (
            <button type="button" onClick={() => { commit(undo); setUndo(null) }} className={btn}>
              <RotateCcw className="size-3.5" /> Hoàn tác
            </button>
          )}
          <button type="button" onClick={useTemplate} disabled={d.description === DESCRIPTION_TEMPLATE} className={cn(btnBase, 'border-accent bg-accent text-white hover:bg-accent-hover')}>
            <Wand2 className="size-3.5" /> Dùng mẫu
          </button>
        </div>
      </div>

      <ol aria-labelledby="mo-ta-label" className="space-y-3">
        {blocks.map((b, i) => (
          <li key={b.id} className="rounded-sm border border-line bg-white p-3">
            {b.type === 'text' ? (
              <textarea
                aria-label={`Đoạn chữ ${i + 1}`}
                className="min-h-32 w-full resize-y rounded-sm border border-line bg-surface px-3 py-2.5 text-[13px] leading-relaxed outline-none focus:border-accent"
                value={b.text}
                onChange={(e) => patch(b.id, { text: e.target.value })}
                onPaste={(e) => takeImage(e, b.id)}
                onDrop={(e) => takeImage(e, b.id)}
                placeholder="Viết giới thiệu, lịch trình, khách mời…  (cách một dòng trống để tách đoạn, dán ảnh được luôn)"
              />
            ) : (
              <ImageDrop kind="intro" label={`Ảnh ${i + 1}`} size="kích cỡ tuỳ ý" aspect="16 / 9" fit="contain" value={b.url} onChange={(url) => patch(b.id, { url })} />
            )}
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                {b.type === 'text' ? 'Chữ' : 'Ảnh'} · {i + 1}/{blocks.length}
              </span>
              <div className="flex gap-1.5">
                <Tool label="Chuyển lên" onClick={() => move(i, -1)} disabled={i === 0}>
                  <ArrowUp className="size-4" />
                </Tool>
                <Tool label="Chuyển xuống" onClick={() => move(i, 1)} disabled={i === blocks.length - 1}>
                  <ArrowDown className="size-4" />
                </Tool>
                <Tool label="Xoá khối này" onClick={() => remove(b.id)}>
                  <Trash2 className="size-4" />
                </Tool>
              </div>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => add(textBlock(''))} className={btn}>
          <Type className="size-3.5" /> Thêm đoạn chữ
        </button>
        <button type="button" onClick={() => add(imageBlock())} disabled={full} className={btn}>
          <ImagePlus className="size-3.5" /> Thêm ảnh
        </button>
      </div>
      {pasting && <p role="status" className="mt-2 text-xs font-semibold text-muted">Đang tải ảnh lên…</p>}
      {pasteError && <p role="alert" className="mt-2 text-xs font-semibold text-danger">{pasteError}</p>}
      {full && (
        <p role="status" className="mt-2 text-xs font-semibold text-danger">
          {imageCount > MAX_IMAGES ? `Đang có ${imageCount} ảnh, vượt mức ${MAX_IMAGES} ảnh mỗi sự kiện. Hãy xoá bớt.` : `Đã đủ ${MAX_IMAGES} ảnh, không thể thêm ảnh nữa.`}
        </p>
      )}

      {error ? (
        <span data-error className="mt-2 block text-xs font-semibold text-danger">{error}</span>
      ) : (
        <span className="mt-2 block text-xs text-muted">
          Chữ và ảnh xen kẽ tuỳ ý, hiện đúng thứ tự trong phần "Giới thiệu" của trang sự kiện; ảnh JPG/PNG/WebP, kích cỡ tuỳ ý. Thay các phần trong [ngoặc vuông] bằng nội dung thật. {total} / {MAX_DESCRIPTION} ký tự (mỗi ảnh tính ~60 ký tự).
        </span>
      )}
    </div>
  )
}