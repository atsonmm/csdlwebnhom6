import { useState } from 'react'
import { ChevronDown, Copy, Plus, RotateCcw, Trash2 } from 'lucide-react'
import Button from '@/components/common/Button'
import { LETTERS, outlineOf } from '@/utils/venueGeometry'
import { MAX_GROUPS, suggestCapacity } from './useMapEditor'

/* Bảng thuộc tính của trình dựng sơ đồ (chỉ giao diện — mọi thay đổi đi qua `ed` của useMapEditor) */
export const small = 'h-9 w-full rounded-sm border border-line bg-white px-2.5 text-sm outline-none focus:border-accent'
const numOr = (v, d) => (v === '' || v === null || Number.isNaN(Number(v)) ? d : Number(v))

export function Section({ title, aside, children }) {
  return (
    <section className="border-b border-line px-4 py-4">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-medium tracking-[0.1em] uppercase">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Num({ label, value, onChange, min, max, step = 1, hint }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold">
        {label}
        {hint && <span className="ml-1 font-normal text-muted">{hint}</span>}
      </span>
      <input type="number" className={small} value={value ?? ''} min={min} max={max} step={step} onChange={(e) => onChange(numOr(e.target.value, min ?? 0))} />
    </label>
  )
}

function Range({ label, value, onChange, min, max, step = 1, unit = '' }) {
  return (
    <label className="block">
      <span className="mb-1 flex justify-between text-xs font-semibold">
        {label}
        <span className="tabular-nums text-muted">
          {value}
          {unit}
        </span>
      </span>
      <input type="range" className="w-full accent-ink" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

function GroupSelect({ groups, value, onChange }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold">Hạng giá</span>
      <select className={small} value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {groups.map((g, i) => (
          <option key={i} value={i}>
            {g.label}
          </option>
        ))}
      </select>
    </label>
  )
}

/* ---------- hạng giá ---------- */
export function GroupsPanel({ ed }) {
  const { spec } = ed
  const used = new Set(spec.zones.map((z) => z.group))
  const [open, setOpen] = useState(null) // hạng đang mở phần "Độ tuổi · quyền lợi · chính sách"
  return (
    <Section
      title={`Hạng giá (${spec.groups.length}/${MAX_GROUPS})`}
      aside={
        <Button size="xs" variant="light" disabled={spec.groups.length >= MAX_GROUPS} onClick={ed.addGroup}>
          <Plus className="size-3.5" /> Thêm
        </Button>
      }
    >
      <ul className="space-y-2">
        {spec.groups.map((g, i) => (
          <li key={i} className="grid grid-cols-[36px_1fr_64px_32px] items-center gap-2 rounded-sm">
            <input type="color" aria-label={`Màu hạng ${g.label}`} value={g.color} onChange={(e) => ed.setGroup(i, { color: e.target.value })} className="h-9 w-9 cursor-pointer rounded-sm border border-line" />
            <input aria-label="Tên hạng giá" className={small} value={g.label} maxLength={30} onChange={(e) => ed.setGroup(i, { label: e.target.value })} />
            <input aria-label="Tối đa mỗi đơn" title="Tối đa vé mỗi tài khoản cho mỗi suất (1–10)" type="number" min={1} max={10} className={small} value={g.maxPerOrder} onChange={(e) => ed.setGroup(i, { maxPerOrder: numOr(e.target.value, 1) })} />
            <button type="button" aria-label={`Xoá hạng ${g.label}`} disabled={spec.groups.length === 1} onClick={() => ed.removeGroup(i)} className="grid size-8 place-items-center rounded-sm border border-line hover:border-danger hover:text-danger disabled:opacity-30">
              <Trash2 className="size-3.5" />
            </button>
            {!used.has(i) && <p className="col-span-4 -mt-1 text-xs text-danger">Chưa có khu nào thuộc hạng này</p>}
            <button
              type="button"
              aria-expanded={open === i}
              onClick={() => setOpen(open === i ? null : i)}
              className="col-span-4 -mt-1 flex items-center gap-1 text-left text-xs font-semibold text-muted hover:text-ink"
            >
              <ChevronDown className={`size-3.5 transition ${open === i ? '' : ''}`} />
              Độ tuổi · quyền lợi · chính sách
              {(g.minAge || g.perks || g.policy) && <span className="ml-1 rounded bg-accent px-1 text-white">đã nhập</span>}
            </button>
            {open === i && (
              <div className="col-span-4 space-y-2 rounded-sm border border-line bg-bg p-2.5">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold">
                    Độ tuổi tối thiểu <span className="font-normal text-muted">(để trống = không giới hạn)</span>
                  </span>
                  <input aria-label={`Độ tuổi tối thiểu hạng ${g.label}`} type="number" min={0} max={99} className={small} value={g.minAge ?? ''} placeholder="vd 16" onChange={(e) => ed.setGroup(i, { minAge: e.target.value === '' ? null : Number(e.target.value) })} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold">Quyền lợi</span>
                  <textarea aria-label={`Quyền lợi hạng ${g.label}`} rows={3} maxLength={500} className={`${small} h-auto py-1.5`} value={g.perks || ''} placeholder="- 01 vé vào cổng · Quà tặng: vòng tay, photocard" onChange={(e) => ed.setGroup(i, { perks: e.target.value })} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold">Chính sách</span>
                  <textarea aria-label={`Chính sách hạng ${g.label}`} rows={3} maxLength={1000} className={`${small} h-auto py-1.5`} value={g.policy || ''} placeholder="vd Không hoàn / đổi vé. Trẻ em dưới 16 tuổi đi cùng phụ huynh." onChange={(e) => ed.setGroup(i, { policy: e.target.value })} />
                </label>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">Giá vé của từng hạng nhập ở bước tạo sự kiện. Ô số = tối đa vé mỗi đơn. Độ tuổi, quyền lợi, chính sách hiện trong hộp thoại khi khách bấm chọn khu.</p>
    </Section>
  )
}

/* ---------- khu / vật đang chọn ---------- */
export function SelectionPanel({ ed, sel, setSel, derived, seatEdit, setSeatEdit }) {
  const { spec } = ed
  if (!sel) {
    return (
      <Section title="Đang chọn">
        <p className="text-sm text-muted">Bấm một khu, khối ghế hoặc sân khấu trên sơ đồ để sửa. Dùng thanh công cụ bên trái để vẽ khu mới.</p>
      </Section>
    )
  }

  if (sel.type === 'decor') {
    const d = spec.decor[sel.index]
    if (!d) return null
    return (
      <Section
        title={d.kind === 'stage' ? 'Sân khấu' : d.kind === 'label' ? 'Nhãn chữ' : 'Vật trang trí'}
        aside={
          <button type="button" aria-label="Xoá" onClick={() => (ed.removeDecor(sel.index), setSel(null))} className="grid size-8 place-items-center rounded-sm border border-line hover:border-danger hover:text-danger">
            <Trash2 className="size-4" />
          </button>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold">Chữ hiển thị</span>
            <input className={small} value={d.label} maxLength={40} onChange={(e) => ed.setDecor(sel.index, { label: e.target.value })} />
          </label>
          {d.kind === 'label' ? (
            <Range label="Cỡ chữ" value={d.size} min={8} max={60} onChange={(v) => ed.setDecor(sel.index, { size: v })} />
          ) : (
            <>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold">Loại</span>
                <select className={small} value={d.kind} onChange={(e) => ed.setDecor(sel.index, { kind: e.target.value })}>
                  <option value="stage">Sân khấu</option>
                  <option value="block">Vật trang trí (FOH, LED, lối đi…)</option>
                </select>
              </label>
              <VertexHint sel={sel} points={d.points} onRemove={(k) => ed.setDecor(sel.index, { points: d.points.filter((_, j) => j !== k) })} />
            </>
          )}
        </div>
      </Section>
    )
  }

  const z = spec.zones[sel.index]
  if (!z) return null
  const dv = derived[sel.index]
  const actions = (
    <div className="flex gap-1.5">
      <button type="button" aria-label="Nhân đôi khu" title="Nhân đôi" onClick={() => setSel({ type: 'zone', index: ed.duplicateZone(sel.index) })} className="grid size-8 place-items-center rounded-sm border border-line hover:border-ink">
        <Copy className="size-4" />
      </button>
      <button type="button" aria-label="Xoá khu" title="Xoá" onClick={() => (ed.removeZone(sel.index), setSel(null))} className="grid size-8 place-items-center rounded-sm border border-line hover:border-danger hover:text-danger">
        <Trash2 className="size-4" />
      </button>
    </div>
  )
  const common = (
    <>
      <label className="block">
        <span className="mb-1 block text-xs font-semibold">Tên khu</span>
        <input className={small} value={z.label} maxLength={30} onChange={(e) => ed.setZone(sel.index, { label: e.target.value })} />
      </label>
      <GroupSelect groups={spec.groups} value={z.group} onChange={(v) => ed.setZone(sel.index, { group: v })} />
    </>
  )

  if (z.kind === 'standing') {
    return (
      <Section title="Khu đứng" aside={actions}>
        <div className="space-y-3">
          {common}
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <Num label="Sức chứa" value={z.capacity} min={1} max={50000} onChange={(v) => ed.setZone(sel.index, { capacity: v })} />
            <Button size="sm" variant="light" onClick={() => ed.setZone(sel.index, { capacity: suggestCapacity(z.points) })} title="Ước tính theo diện tích">
              Theo diện tích
            </Button>
          </div>
          <VertexHint sel={sel} points={z.points} onRemove={(k) => ed.setZone(sel.index, { points: z.points.filter((_, j) => j !== k) })} />
        </div>
      </Section>
    )
  }

  const s = z.seating
  const set = (patch) => ed.setSeating(sel.index, patch)
  const counts = s.rowCounts?.length ? s.rowCounts.join(', ') : ''
  return (
    <Section title={`Khối ghế · ${dv.count} ghế`} aside={actions}>
      <div className="space-y-3">
        {common}
        <label className="flex items-center gap-2 rounded-sm border border-line bg-bg px-3 py-2 text-sm font-semibold">
          <input type="checkbox" checked={seatEdit} onChange={(e) => setSeatEdit(e.target.checked)} className="size-4 accent-ink" />
          Sửa từng ghế
          <span className="ml-auto text-xs font-normal text-muted">bấm ghế: bỏ → xe lăn → thường</span>
        </label>
        {(s.removed.length > 0 || s.accessible.length > 0) && (
          <p className="text-xs text-muted">
            Đã bỏ {s.removed.length} ghế · {s.accessible.length} ghế xe lăn{' '}
            <button type="button" className="font-semibold text-ink underline" onClick={() => set({ removed: [], accessible: [] })}>
              Đặt lại
            </button>
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Num label="Số hàng" value={s.rows} min={1} max={60} onChange={(v) => set({ rows: v, rowCounts: null })} />
          <Num label="Ghế mỗi hàng" value={s.seatsPerRow} min={1} max={80} onChange={(v) => set({ seatsPerRow: v, rowCounts: null })} />
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold">
            Số ghế từng hàng <span className="font-normal text-muted">(khối hình thang, vd 10, 12, 14)</span>
          </span>
          <input
            className={small}
            placeholder="để trống = mọi hàng bằng nhau"
            defaultValue={counts}
            key={counts}
            onBlur={(e) => {
              const list = e.target.value.split(/[,\s]+/).map(Number).filter((n) => n >= 1 && n <= 80)
              set(list.length ? { rowCounts: list, rows: list.length, seatsPerRow: Math.max(...list) } : { rowCounts: null })
            }}
          />
        </label>
        <Range label="Độ cong hàng ghế" value={s.curve} min={0} max={1500} step={10} onChange={(v) => set({ curve: v > 0 && v < 20 ? 20 : v })} />
        <Range label="Xoay" value={s.rotation} min={-180} max={180} unit="°" onChange={(v) => set({ rotation: v })} />
        <div className="grid grid-cols-2 gap-2">
          <Range label="Khoảng cách ghế" value={s.spacing} min={4} max={60} onChange={(v) => set({ spacing: v })} />
          <Range label="Khoảng cách hàng" value={s.rowGap} min={4} max={60} onChange={(v) => set({ rowGap: v })} />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold">Hàng đầu</span>
            <select className={small} value={s.rowStart} onChange={(e) => set({ rowStart: e.target.value })}>
              {LETTERS.split('').map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <Num label="Số ghế đầu" value={s.numberStart} min={0} max={999} onChange={(v) => set({ numberStart: v })} />
          <label className="block">
            <span className="mb-1 block text-xs font-semibold">Đánh số</span>
            <select className={small} value={s.numberStep} onChange={(e) => set({ numberStep: Number(e.target.value) })}>
              <option value={1}>1, 2, 3…</option>
              <option value={2}>chẵn / lẻ</option>
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={s.reverse} onChange={(e) => set({ reverse: e.target.checked })} className="size-4 accent-ink" />
          Đánh số từ phải sang trái
        </label>
        <div className="flex flex-wrap gap-2 border-t border-dashed border-line pt-3">
          {z.points ? (
            <Button size="xs" variant="light" onClick={() => ed.setZone(sel.index, { points: null })}>
              <RotateCcw className="size-3.5" /> Viền tự động theo ghế
            </Button>
          ) : (
            <Button size="xs" variant="light" onClick={() => ed.setZone(sel.index, { points: outlineOf(s).filter((_, k, a) => a.length <= 24 || k % Math.ceil(a.length / 24) === 0) })}>
              Tự chỉnh đường viền
            </Button>
          )}
        </div>
        {z.points && <VertexHint sel={sel} points={z.points} onRemove={(k) => ed.setZone(sel.index, { points: z.points.filter((_, j) => j !== k) })} />}
      </div>
    </Section>
  )
}

function VertexHint({ sel, points, onRemove }) {
  return (
    <p className="text-xs leading-relaxed text-muted">
      Kéo ô vàng để sửa đỉnh, kéo chấm giữa cạnh để thêm đỉnh.
      {sel.vertex !== undefined && points.length > 3 && (
        <>
          {' '}
          <button type="button" className="font-semibold text-danger underline" onClick={() => onRemove(sel.vertex)}>
            Xoá đỉnh {sel.vertex + 1}
          </button>
        </>
      )}
    </p>
  )
}

/* ---------- danh sách khu + tổng ---------- */
export function ZoneList({ ed, derived, sel, setSel }) {
  const { spec } = ed
  const seats = derived.reduce((n, d, i) => n + (spec.zones[i].kind === 'seated' ? d.count : 0), 0)
  const standing = derived.reduce((n, d, i) => n + (spec.zones[i].kind === 'standing' ? d.count : 0), 0)
  return (
    <Section title={`Các khu (${spec.zones.length})`}>
      <p className="mb-2 text-xs text-muted">
        {seats.toLocaleString('vi-VN')} ghế · {standing.toLocaleString('vi-VN')} chỗ đứng · tổng <b className="text-ink">{(seats + standing).toLocaleString('vi-VN')}</b>
      </p>
      {spec.zones.length === 0 ? (
        <p className="rounded-sm border border-dashed border-line px-3 py-4 text-center text-xs text-muted">Chưa có khu nào — vẽ khu đứng hoặc đặt khối ghế.</p>
      ) : (
        <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
          {spec.zones.map((z, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => setSel({ type: 'zone', index: i })}
                className={`flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs ${sel?.type === 'zone' && sel.index === i ? 'bg-ink text-bg' : 'hover:bg-bg'}`}
              >
                <span className="size-3 shrink-0 rounded-full border border-line" style={{ background: spec.groups[z.group]?.color }} />
                <b className="min-w-0 flex-1 truncate">{z.label}</b>
                <span className="tabular-nums">{z.kind === 'seated' ? `${derived[i].count} ghế` : `${derived[i].count} đứng`}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}
