import { useCallback, useMemo, useRef } from 'react'
import { useDraftState } from '@/hooks/useDraftState'
import { SEATING_DEFAULTS, centroid, outlineOf, rowLabelsOf, seatRadius, seatsOf } from '@/utils/venueGeometry'

/* ==========================================================================
   LOGIC của trình dựng sơ đồ vector (không có giao diện) — spec v3 giống hệt dữ liệu gửi
   POST/PUT /api/organizer/venue-maps. Giao diện (MapBuilder, BuilderCanvas, BuilderPanels) chỉ gọi các hàm ở đây,
   nên đổi giao diện không phải sửa logic.
   ========================================================================== */
export const PALETTE = ['#f2b705', '#e4572e', '#3b7dd8', '#2a9d8f', '#d27fca', '#7cc4f2', '#f07a7a', '#8ab17d', '#a26ad8', '#45b649', '#f08a24', '#2b5bd7']
export const WIDTH = 1000
export const MAX_GROUPS = 16
const HISTORY = 60
const r1 = (v) => Math.round(v * 10) / 10

export const rect = (x, y, w, h) => [[r1(x), r1(y)], [r1(x + w), r1(y)], [r1(x + w), r1(y + h)], [r1(x), r1(y + h)]]

export function blankSpec() {
  return {
    version: 3,
    name: '',
    imageUrl: null,
    showImage: false,
    imageOpacity: 0.35,
    height: 700,
    groups: [
      { label: 'VIP', color: PALETTE[0], maxPerOrder: 4, perks: '' },
      { label: 'Thường', color: PALETTE[2], maxPerOrder: 10, perks: '' },
    ],
    decor: [{ kind: 'stage', label: 'SÂN KHẤU', points: rect(350, 30, 300, 70) }],
    zones: [],
  }
}

/** Spec từ máy chủ / bản nháp → dạng đầy đủ để sửa (khối ghế đủ mọi thông số) */
export function normalize(spec) {
  const s = spec?.version === 3 ? spec : blankSpec()
  return {
    version: 3,
    name: s.name || '',
    imageUrl: s.imageUrl || null,
    showImage: Boolean(s.showImage),
    imageOpacity: s.imageOpacity ?? 0.35,
    height: s.height || 700,
    groups: (s.groups || []).map((g, i) => ({ label: g.label, color: g.color || PALETTE[i % PALETTE.length], maxPerOrder: g.maxPerOrder ?? 10, perks: g.perks || '', minAge: g.minAge ?? null, policy: g.policy || '' })),
    decor: (s.decor || []).map((d) => ({ ...d })),
    zones: (s.zones || []).map((z) =>
      z.kind === 'seated'
        ? { ...z, points: z.points || null, seating: { ...SEATING_DEFAULTS, ...z.seating, rowCounts: z.seating.rowCounts || null } }
        : { ...z },
    ),
  }
}

/** Spec gửi máy chủ (bỏ khoá chỉ dùng ở trình duyệt) */
export function toBody(spec) {
  return {
    ...spec,
    name: spec.name.trim(),
    groups: spec.groups.map((g) => ({ ...g, label: g.label.trim(), maxPerOrder: Number(g.maxPerOrder) || 10, perks: (g.perks || '').trim(), policy: (g.policy || '').trim(), minAge: g.minAge === '' || g.minAge == null ? null : Number(g.minAge) })),
    zones: spec.zones.map((z) => ({ ...z, label: z.label.trim(), ...(z.kind === 'standing' ? { capacity: Number(z.capacity) || 0 } : {}) })),
  }
}

/** Diện tích đa giác → sức chứa gợi ý cho khu đứng (~1 người / 30 đơn vị², làm tròn 10) */
export function suggestCapacity(points) {
  let a = 0
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i]
    const [x1, y1] = points[(i + 1) % points.length]
    a += x0 * y1 - x1 * y0
  }
  return Math.max(10, Math.round(Math.abs(a) / 2 / 30 / 10) * 10)
}

/** Hình vẽ của từng khu (ghế, đường viền, tâm) — tính lại khi khu đó đổi */
export function useDerived(spec) {
  const cache = useRef(new WeakMap())
  return useMemo(
    () =>
      spec.zones.map((z) => {
        const hit = cache.current.get(z)
        if (hit) return hit
        let out
        if (z.kind === 'seated') {
          const seats = seatsOf(z.seating, { includeRemoved: true })
          const outline = z.points || outlineOf(z.seating)
          out = { seats, outline, center: centroid(outline), rowLabels: rowLabelsOf(z.seating), r: seatRadius(z.seating), count: seats.filter((q) => !q.removed).length }
        } else {
          out = { outline: z.points, center: centroid(z.points), count: Number(z.capacity) || 0 }
        }
        cache.current.set(z, out)
        return out
      }),
    [spec.zones],
  )
}

const uniqueLabel = (zones, base) => {
  const used = new Set(zones.map((z) => z.label.trim().toLowerCase()))
  if (!used.has(base.toLowerCase())) return base
  let n = 2
  while (used.has(`${base} ${n}`.toLowerCase())) n++
  return `${base} ${n}`
}

const shift = (pts, dx, dy) => pts.map(([x, y]) => [r1(x + dx), r1(y + dy)])

/**
 * Trạng thái trình dựng + lịch sử hoàn tác. key: khoá bản nháp (sessionStorage) để tải lại trang không mất việc.
 * update(fn) ghi lịch sử; checkpoint() + update(fn, false) dùng khi kéo thả (một bước hoàn tác cho cả lần kéo).
 */
export function useMapEditor(key, initial) {
  const draft = useDraftState(key, () => normalize(initial), { session: true })
  // bản nháp cũ (trước khi có showImage / imageOpacity) vẫn mở được
  const spec = useMemo(() => ({ showImage: false, imageOpacity: 0.35, ...draft.value }), [draft.value])
  const setSpec = draft.set
  const past = useRef([])
  const future = useRef([])
  const latest = useRef(spec)
  latest.current = spec

  const checkpoint = useCallback(() => {
    past.current = [...past.current.slice(-HISTORY + 1), latest.current]
    future.current = []
  }, [])

  const update = useCallback(
    (fn, record = true) => {
      if (record) checkpoint()
      const next = fn(latest.current)
      latest.current = next
      setSpec(next)
    },
    [checkpoint, setSpec],
  )

  const undo = useCallback(() => {
    const prev = past.current.pop()
    if (!prev) return
    future.current.push(latest.current)
    latest.current = prev
    setSpec(prev)
  }, [setSpec])

  const redo = useCallback(() => {
    const next = future.current.pop()
    if (!next) return
    past.current.push(latest.current)
    latest.current = next
    setSpec(next)
  }, [setSpec])

  const replaceAll = useCallback((s) => update(() => normalize(s)), [update])

  /* ---------- thao tác trên khu ---------- */
  const setZone = useCallback((i, patch, record = true) => update((s) => ({ ...s, zones: s.zones.map((z, j) => (j === i ? { ...z, ...(typeof patch === 'function' ? patch(z) : patch) } : z)) }), record), [update])
  const setSeating = useCallback((i, patch, record = true) => setZone(i, (z) => ({ seating: { ...z.seating, ...patch } }), record), [setZone])
  const setDecor = useCallback((i, patch, record = true) => update((s) => ({ ...s, decor: s.decor.map((d, j) => (j === i ? { ...d, ...(typeof patch === 'function' ? patch(d) : patch) } : d)) }), record), [update])

  const addStanding = useCallback(
    (points, group = 0) => {
      let index = 0
      update((s) => {
        index = s.zones.length
        return { ...s, zones: [...s.zones, { label: uniqueLabel(s.zones, 'Khu đứng'), group: Math.min(group, s.groups.length - 1), kind: 'standing', points, capacity: suggestCapacity(points) }] }
      })
      return index
    },
    [update],
  )

  const addSeated = useCallback(
    (x, y, group = 0) => {
      let index = 0
      update((s) => {
        index = s.zones.length
        const seating = { ...SEATING_DEFAULTS, x: r1(x), y: r1(y), rows: 5, seatsPerRow: 10, rowCounts: null }
        return { ...s, zones: [...s.zones, { label: uniqueLabel(s.zones, 'Khối ghế'), group: Math.min(group, s.groups.length - 1), kind: 'seated', points: null, seating }] }
      })
      return index
    },
    [update],
  )

  const addDecor = useCallback(
    (item) => {
      let index = 0
      update((s) => {
        index = s.decor.length
        return { ...s, decor: [...s.decor, item] }
      })
      return index
    },
    [update],
  )

  const removeZone = useCallback((i) => update((s) => ({ ...s, zones: s.zones.filter((_, j) => j !== i) })), [update])
  const removeDecor = useCallback((i) => update((s) => ({ ...s, decor: s.decor.filter((_, j) => j !== i) })), [update])

  const duplicateZone = useCallback(
    (i) => {
      let index = 0
      update((s) => {
        const z = s.zones[i]
        index = s.zones.length
        const copy =
          z.kind === 'seated'
            ? { ...z, points: z.points && shift(z.points, 30, 30), seating: { ...z.seating, x: r1(z.seating.x + 30), y: r1(z.seating.y + 30) } }
            : { ...z, points: shift(z.points, 30, 30) }
        return { ...s, zones: [...s.zones, { ...copy, label: uniqueLabel(s.zones, z.label) }] }
      })
      return index
    },
    [update],
  )

  /** Di chuyển cả khu / vật trang trí theo (dx, dy) tính từ bản gốc lúc bắt đầu kéo */
  const moveZone = useCallback(
    (i, orig, dx, dy) =>
      setZone(i, orig.kind === 'seated' ? { points: orig.points && shift(orig.points, dx, dy), seating: { ...orig.seating, x: r1(orig.seating.x + dx), y: r1(orig.seating.y + dy) } } : { points: shift(orig.points, dx, dy) }, false),
    [setZone],
  )
  const moveDecor = useCallback(
    (i, orig, dx, dy) => setDecor(i, orig.kind === 'label' ? { x: r1(orig.x + dx), y: r1(orig.y + dy) } : { points: shift(orig.points, dx, dy) }, false),
    [setDecor],
  )

  /** Bấm một ghế ở chế độ "Sửa từng ghế": thường → bỏ (lối đi) → xe lăn → thường */
  const cycleSeat = useCallback(
    (i, key) =>
      setSeating(i, (() => {
        const z = latest.current.zones[i]
        const removed = new Set(z.seating.removed)
        const accessible = new Set(z.seating.accessible)
        if (removed.has(key)) {
          removed.delete(key)
          accessible.add(key)
        } else if (accessible.has(key)) accessible.delete(key)
        else removed.add(key)
        return { removed: [...removed].sort(), accessible: [...accessible].sort() }
      })()),
    [setSeating],
  )

  /* ---------- hạng giá ---------- */
  const setGroup = useCallback((i, patch) => update((s) => ({ ...s, groups: s.groups.map((g, j) => (j === i ? { ...g, ...patch } : g)) })), [update])
  const addGroup = useCallback(
    () => update((s) => ({ ...s, groups: [...s.groups, { label: `Hạng ${s.groups.length + 1}`, color: PALETTE[s.groups.length % PALETTE.length], maxPerOrder: 10, perks: '' }] })),
    [update],
  )
  const removeGroup = useCallback(
    (i) =>
      update((s) => ({
        ...s,
        groups: s.groups.filter((_, j) => j !== i),
        zones: s.zones.map((z) => ({ ...z, group: z.group === i ? 0 : z.group > i ? z.group - 1 : z.group })), // khu của hạng bị xoá → hạng đầu
      })),
    [update],
  )

  return {
    spec, update, checkpoint, undo, redo, replaceAll, clearDraft: draft.clear,
    canUndo: past.current.length > 0, canRedo: future.current.length > 0,
    setZone, setSeating, setDecor, addStanding, addSeated, addDecor, removeZone, removeDecor, duplicateZone, moveZone, moveDecor, cycleSeat,
    setGroup, addGroup, removeGroup,
    setMeta: (patch) => update((s) => ({ ...s, ...patch })),
  }
}
