/**
 * Hình học sơ đồ vector — bản JavaScript của backend/app/services/venue_geometry.py (phải tính GIỐNG HỆT).
 * Dùng để xem trước khối ghế ngay khi Ban tổ chức kéo thả / đổi thông số; khi lưu máy chủ tính lại từ spec.
 *
 * Khối ghế (seating): { x, y, rotation, rows, seatsPerRow, rowCounts?, spacing, rowGap, curve,
 *   rowStart, numberStart, numberStep, reverse, removed: ['A3'], accessible: ['K1'] }
 * Trong hệ toạ độ riêng của khối, trục y hướng ra xa sân khấu (hàng sau có y lớn hơn).
 */
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const EDGE_PAD = 0.5
const ARC_STEPS = 10
const r1 = (v) => Math.round(v * 10) / 10

export const SEATING_DEFAULTS = {
  rotation: 0, spacing: 14, rowGap: 14, curve: 0, rowStart: 'A', numberStart: 1, numberStep: 1, reverse: false, removed: [], accessible: [],
}

export function rowLabel(start, r) {
  let n = LETTERS.indexOf(start) + r + 1
  let out = ''
  while (n) {
    const rem = (n - 1) % 26
    out = LETTERS[rem] + out
    n = Math.floor((n - 1) / 26)
  }
  return out
}

export const rowCounts = (s) => (s.rowCounts?.length ? [...s.rowCounts] : Array.from({ length: s.rows }, () => s.seatsPerRow))

function local(s, r, t, dr = 0) {
  if (!s.curve) return [t * s.spacing, r * s.rowGap + dr]
  const base = s.curve + r * s.rowGap
  const th = (t * s.spacing) / base
  const rho = base + dr
  return [rho * Math.sin(th), rho * Math.cos(th) - s.curve]
}

function world(s, [lx, ly]) {
  const a = (s.rotation * Math.PI) / 180
  return [r1(s.x + lx * Math.cos(a) - ly * Math.sin(a)), r1(s.y + lx * Math.sin(a) + ly * Math.cos(a))]
}

/** Ghế của khối: [{ row, num, key, x, y, accessible, removed }] — includeRemoved: kèm cả ghế đã bỏ (trình dựng) */
export function seatsOf(s, { includeRemoved = false } = {}) {
  const removed = new Set(s.removed || [])
  const accessible = new Set(s.accessible || [])
  const out = []
  rowCounts(s).forEach((n, r) => {
    const row = rowLabel(s.rowStart, r)
    for (let i = 0; i < n; i++) {
      const idx = s.reverse ? n - 1 - i : i
      const num = s.numberStart + idx * s.numberStep
      const key = `${row}${num}`
      const gone = removed.has(key)
      if (gone && !includeRemoved) continue
      const [x, y] = world(s, local(s, r, i - (n - 1) / 2))
      out.push({ r, row, num, key, x, y, accessible: accessible.has(key), removed: gone })
    }
  })
  out.sort((a, b) => a.r - b.r || a.num - b.num)
  return out
}

export function rowLabelsOf(s) {
  return rowCounts(s).map((n, r) => {
    const [x, y] = world(s, local(s, r, -(n - 1) / 2 - 1.4))
    return { x, y, text: rowLabel(s.rowStart, r) }
  })
}

function edge(s, r, n, dr, forward) {
  const half = (n - 1) / 2 + EDGE_PAD
  const steps = s.curve ? ARC_STEPS : 1
  const ts = Array.from({ length: steps + 1 }, (_, k) => -half + (2 * half * k) / steps)
  if (!forward) ts.reverse()
  return ts.map((t) => local(s, r, t, dr))
}

/** Đường viền bao quanh mọi vị trí ghế: [[x, y], …] */
export function outlineOf(s) {
  const counts = rowCounts(s)
  const last = counts.length - 1
  const padR = s.rowGap * EDGE_PAD
  let pts = edge(s, 0, counts[0], -padR, true)
  if (last > 1) pts = pts.concat(counts.map((n, r) => local(s, r, (n - 1) / 2 + EDGE_PAD)).slice(1, -1))
  pts = pts.concat(edge(s, last, counts[last], padR, false))
  if (last > 1) pts = pts.concat(counts.map((n, r) => local(s, r, -(n - 1) / 2 - EDGE_PAD)).slice(1, -1).reverse())
  return pts.map((p) => world(s, p))
}

export const seatRadius = (s) => r1(Math.min(s.spacing, s.rowGap) * 0.4)

const num = (v) => String(r1(v))
export const pointsAttr = (pts) => pts.map(([x, y]) => `${num(x)},${num(y)}`).join(' ')
export const parsePoints = (attr) => attr.trim().split(/\s+/).map((p) => p.split(',').map(Number))

/** Tâm vùng của đa giác (đặt nhãn) */
export function centroid(pts) {
  let a = 0
  let cx = 0
  let cy = 0
  const n = pts.length
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[(i + 1) % n]
    const cr = x0 * y1 - x1 * y0
    a += cr
    cx += (x0 + x1) * cr
    cy += (y0 + y1) * cr
  }
  if (Math.abs(a) < 1e-6) return [r1(pts.reduce((s, p) => s + p[0], 0) / n), r1(pts.reduce((s, p) => s + p[1], 0) / n)]
  return [r1(cx / (3 * a)), r1(cy / (3 * a))]
}

export function bbox(pts) {
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }
}

/** Điểm (x, y) có nằm trong đa giác không (tia ngang) */
export function inside([x, y], poly) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x0, y0] = poly[i]
    const [x1, y1] = poly[j]
    if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) hit = !hit
  }
  return hit
}
