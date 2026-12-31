import { useEffect, useRef, useState } from 'react'
import { Armchair, Grid3x3, ImagePlus, Loader2, MousePointer2, PenTool, Redo2, Square, SquareDashed, Theater, Type, Undo2, X, ZoomIn, ZoomOut } from 'lucide-react'
import { api, upload } from '@/services/api'
import Button from '@/components/common/Button'
import { prepareImage } from '@/utils/imageFile'
import { cn } from '@/utils/utils'
import { ErrorBox } from './ui'
import BuilderCanvas from './mapBuilder/BuilderCanvas'
import { GroupsPanel, Section, SelectionPanel, ZoneList, small } from './mapBuilder/BuilderPanels'
import { toBody, useDerived, useMapEditor } from './mapBuilder/useMapEditor'

/* ==========================================================================
   TRÌNH DỰNG SƠ ĐỒ VECTOR (mức 3) — toàn màn hình.
   Khu đứng vẽ tự do (đa giác / chữ nhật), khối ghế (hàng thẳng/cong, xoay, hình thang, bỏ ghế, ghế xe lăn),
   sân khấu / vật trang trí / nhãn chữ; ảnh sơ đồ thật làm nền mờ để vẽ theo (không bắt buộc).
   Một sơ đồ có thể gộp khu đứng + khu ngồi. mapId có → sửa (PUT). onSaved(map đã lưu).
   ========================================================================== */
const TOOLS = [
  { id: 'select', label: 'Chọn / kéo', icon: MousePointer2, key: 'v' },
  { id: 'polygon', label: 'Vẽ khu đứng (đa giác)', icon: PenTool, key: 'p' },
  { id: 'rect', label: 'Khu đứng chữ nhật', icon: Square, key: 'r' },
  { id: 'seats', label: 'Đặt khối ghế', icon: Armchair, key: 's' },
  { id: 'stage', label: 'Sân khấu', icon: Theater, key: 't' },
  { id: 'block', label: 'Vật trang trí (FOH, LED…)', icon: SquareDashed, key: 'b' },
  { id: 'label', label: 'Nhãn chữ', icon: Type, key: 'l' },
]
const HINT = {
  select: 'Bấm để chọn · kéo để di chuyển · Delete để xoá · Ctrl+Z hoàn tác',
  polygon: 'Bấm từng đỉnh · bấm lại đỉnh đầu, bấm đúp hoặc Enter để khép · Esc để huỷ',
  rect: 'Kéo chuột để vẽ khu đứng hình chữ nhật',
  seats: 'Bấm vào nơi đặt hàng ghế đầu của khối',
  stage: 'Kéo chuột để vẽ sân khấu',
  block: 'Kéo chuột để vẽ vật trang trí',
  label: 'Bấm để đặt nhãn chữ',
}
const ZOOMS = [0.75, 1, 1.25, 1.5, 2, 2.5, 3]

export default function MapBuilder({ initial, mapId, onClose, onSaved }) {
  const ed = useMapEditor(`map-form:v3:${mapId ?? 'new'}`, initial)
  const { spec } = ed
  const derived = useDerived(spec)
  const [tool, setTool] = useState('select')
  const [sel, setSel] = useState(null)
  const [seatEdit, setSeatEdit] = useState(false)
  const [snap, setSnap] = useState(true)
  const [zi, setZi] = useState(1)
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const file = useRef(null)

  useEffect(() => setSeatEdit(false), [sel?.type, sel?.index])

  /* ---------- phím tắt ---------- */
  useEffect(() => {
    const onKey = (e) => {
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return
      const k = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault()
        return e.shiftKey ? ed.redo() : ed.undo()
      }
      if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault()
        return ed.redo()
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) {
        e.preventDefault()
        if (sel.type === 'zone') ed.removeZone(sel.index)
        else ed.removeDecor(sel.index)
        return setSel(null)
      }
      if (e.key === 'Escape') return tool === 'select' ? setSel(null) : setTool('select')
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const t = TOOLS.find((x) => x.key === k)
      if (t) setTool(t.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ed, sel, tool])

  const pickImage = async (e) => {
    const picked = e.target.files?.[0]
    e.target.value = ''
    if (!picked) return
    setUploading(true)
    setError('')
    try {
      const { url } = await upload('/organizer/upload?kind=map', await prepareImage(picked))
      ed.setMeta({ imageUrl: url })
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
    }
  }

  const save = async () => {
    setError('')
    if (spec.name.trim().length < 2) return setError('Vui lòng nhập tên sơ đồ (2–60 ký tự)')
    if (!spec.zones.length) return setError('Sơ đồ cần ít nhất 1 khu đứng hoặc khối ghế')
    setBusy(true)
    try {
      const { map } = await api(mapId ? `/organizer/venue-maps/${mapId}` : '/organizer/venue-maps', { method: mapId ? 'PUT' : 'POST', body: toBody(spec) })
      ed.clearDraft()
      onSaved(map)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const close = () => {
    ed.clearDraft()
    onClose()
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Trình dựng sơ đồ" className="fixed inset-0 z-50 flex flex-col bg-surface">
      {/* đầu trang */}
      <p className="bg-[#a87400]/10 px-4 py-2 text-xs font-semibold text-[#7a5500] md:hidden">Dựng sơ đồ nên dùng máy tính để chạm chính xác hơn. Trên điện thoại vẫn xem và sửa nhẹ được.</p>
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-ink px-4 py-2.5 text-bg">
        <h2 className="font-display text-lg font-medium text-bg">{mapId ? 'Sửa sơ đồ' : 'Dựng sơ đồ mới'}</h2>
        <input aria-label="Tên sơ đồ" placeholder="Tên sơ đồ, vd Nhà hát Hoà Bình" className="h-9 min-w-48 flex-1 rounded-sm border border-bg/30 bg-ink px-3 text-sm text-bg outline-none focus:border-bg" value={spec.name} maxLength={60} onChange={(e) => ed.setMeta({ name: e.target.value })} />
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Hoàn tác" title="Hoàn tác (Ctrl+Z)" disabled={!ed.canUndo} onClick={ed.undo} className="grid size-9 place-items-center rounded-sm hover:bg-bg/10 disabled:opacity-30">
            <Undo2 className="size-4" />
          </button>
          <button type="button" aria-label="Làm lại" title="Làm lại (Ctrl+Y)" disabled={!ed.canRedo} onClick={ed.redo} className="grid size-9 place-items-center rounded-sm hover:bg-bg/10 disabled:opacity-30">
            <Redo2 className="size-4" />
          </button>
        </div>
        <Button variant="accent" onClick={save} disabled={busy || uploading}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : null} Lưu sơ đồ
        </Button>
        <button type="button" aria-label="Đóng trình dựng" onClick={close} className="grid size-9 place-items-center rounded-full hover:bg-bg/10">
          <X className="size-5" />
        </button>
      </header>
      {error && (
        <div className="border-b border-line px-4 py-2">
          <ErrorBox message={error} />
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {/* thanh công cụ */}
        <nav aria-label="Công cụ" className="flex w-14 shrink-0 flex-col items-center gap-1.5 border-r border-line bg-bg py-3">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-label={t.label}
              aria-pressed={tool === t.id}
              title={`${t.label} (${t.key.toUpperCase()})`}
              onClick={() => setTool(t.id)}
              className={cn('grid size-10 place-items-center rounded-sm border transition', tool === t.id ? 'border-accent bg-accent/10' : 'border-transparent hover:border-ink')}
            >
              <t.icon className="size-5" />
            </button>
          ))}
          <span className="my-1 h-0.5 w-8 bg-ink/15" />
          <button type="button" aria-label="Bám lưới" aria-pressed={snap} title="Bám lưới 5" onClick={() => setSnap((v) => !v)} className={cn('grid size-10 place-items-center rounded-sm border', snap ? 'border-line bg-white' : 'border-transparent opacity-50')}>
            <Grid3x3 className="size-5" />
          </button>
          <button type="button" aria-label="Phóng to khung vẽ" onClick={() => setZi((i) => Math.min(ZOOMS.length - 1, i + 1))} className="grid size-10 place-items-center rounded-sm hover:bg-ink/10">
            <ZoomIn className="size-5" />
          </button>
          <button type="button" aria-label="Thu nhỏ khung vẽ" onClick={() => setZi((i) => Math.max(0, i - 1))} className="grid size-10 place-items-center rounded-sm hover:bg-ink/10">
            <ZoomOut className="size-5" />
          </button>
          <span className="tabular-nums text-[11px] font-semibold">{Math.round(ZOOMS[zi] * 100)}%</span>
        </nav>

        {/* khung vẽ */}
        <main className="flex min-w-0 flex-1 flex-col">
          <p className="border-b border-line bg-surface px-4 py-1.5 text-xs text-muted">{HINT[tool]}</p>
          <div className="min-h-0 flex-1">
            <BuilderCanvas ed={ed} derived={derived} tool={tool} setTool={setTool} sel={sel} setSel={setSel} seatEdit={seatEdit} snap={snap} zoom={ZOOMS[zi]} bgOpacity={spec.imageOpacity} />
          </div>
        </main>

        {/* bảng thuộc tính */}
        <aside className="w-80 shrink-0 overflow-y-auto border-l border-line bg-surface xl:w-96">
          <SelectionPanel ed={ed} sel={sel} setSel={setSel} derived={derived} seatEdit={seatEdit} setSeatEdit={setSeatEdit} />
          <ZoneList ed={ed} derived={derived} sel={sel} setSel={setSel} />
          <GroupsPanel ed={ed} />
          <Section title="Khung & ảnh nền">
            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 flex justify-between text-xs font-semibold">
                  Chiều cao khung <span className="tabular-nums text-muted">1000 × {spec.height}</span>
                </span>
                <input type="range" className="w-full accent-ink" min={300} max={1600} step={10} value={spec.height} onChange={(e) => ed.setMeta({ height: Number(e.target.value) })} />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pickImage} />
                <Button size="sm" variant="light" onClick={() => file.current?.click()} disabled={uploading}>
                  {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />} {spec.imageUrl ? 'Đổi ảnh nền' : 'Tải ảnh sơ đồ làm nền'}
                </Button>
                {spec.imageUrl && (
                  <button type="button" className="text-xs font-semibold text-danger underline" onClick={() => ed.setMeta({ imageUrl: null })}>
                    Bỏ ảnh
                  </button>
                )}
              </div>
              {spec.imageUrl && (
                <label className="block">
                  <span className="mb-1 flex justify-between text-xs font-semibold">
                    Độ rõ ảnh nền <span className="tabular-nums text-muted">{Math.round(spec.imageOpacity * 100)}%</span>
                  </span>
                  <input type="range" className="w-full accent-ink" min={0.05} max={1} step={0.05} value={spec.imageOpacity} onChange={(e) => ed.setMeta({ imageOpacity: Number(e.target.value) })} />
                </label>
              )}
              {spec.imageUrl && (
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="size-4 accent-ink" checked={spec.showImage} onChange={(e) => ed.setMeta({ showImage: e.target.checked })} />
                  Hiện ảnh nền cho người mua
                </label>
              )}
              <p className="text-xs text-muted">{spec.showImage ? 'Người mua thấy ảnh nền mờ dưới sơ đồ (đúng độ rõ ở trên).' : 'Ảnh nền chỉ để bạn vẽ theo cho đúng, người mua chỉ thấy sơ đồ vector.'}</p>
            </div>
          </Section>
        </aside>
      </div>
    </div>
  )
}
