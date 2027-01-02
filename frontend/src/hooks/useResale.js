import { useCallback, useEffect, useState } from 'react'
import { api } from '@/services/api'
import { tx } from '@/i18n'

/*
 * Chợ vé bán lại (migration 0016) — toàn bộ gọi API nằm ở đây, component chỉ hiển thị.
 * Tài liệu API: docs/FRONTEND_FEATURES_GUIDE.md mục 2.12.
 */

/** Tải một đường dẫn GET → { data, loading, error, reload } (tải lại khi path đổi) */
function useGet(path) {
  const [state, setState] = useState({ path: null, data: null, error: null })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!path) return undefined
    let alive = true
    api(path)
      .then((data) => alive && setState({ path, data, error: null }))
      .catch((err) => alive && setState({ path, data: null, error: err.message }))
    return () => {
      alive = false
    }
  }, [path, tick])
  const reload = useCallback(() => setTick((n) => n + 1), [])
  const loading = Boolean(path) && state.path !== path
  // đổi bộ lọc: giữ danh sách cũ (mờ đi) trong lúc tải, không nháy về "Đang tải…"
  return { data: path ? state.data : null, loading, error: state.path === path ? state.error : null, reload }
}

/** Trang người bán: GET /resale/mine + đăng bán / gỡ tin (tự tải lại sau khi thành công) */
export function useResaleMine(enabled = true) {
  const { data, loading, error, reload } = useGet(enabled ? '/resale/mine' : null)
  const createListing = useCallback(
    async ({ ticketCodes, price, allowPartial }) => {
      const res = await api('/resale/listings', { method: 'POST', body: { ticketCodes, price, allowPartial } })
      reload()
      return res.listing
    },
    [reload],
  )
  const changePrice = useCallback(
    async (id, price) => {
      const res = await api(`/resale/listings/${encodeURIComponent(id)}`, { method: 'PATCH', body: { price } })
      reload()
      return res.listing
    },
    [reload],
  )
  const cancelListing = useCallback(
    async (id) => {
      const res = await api(`/resale/listings/${encodeURIComponent(id)}`, { method: 'DELETE', body: {} })
      reload()
      return res.listing
    },
    [reload],
  )
  return { data, loading, error, reload, createListing, changePrice, cancelListing }
}

/** Trang người bán: GET /resale/earnings → { balance:{held,settled,pending,paid,available}, ledger, withdrawals } */
export function useResaleEarnings() {
  return useGet('/resale/earnings')
}

/** Trang Vé đang bán lại: GET /resale/events → { events:[{slug,title,city,venue,posterUrl,bannerUrl,start,startTime,resaleCount,minPrice}] } */
export function useResaleEvents() {
  return useGet('/resale/events')
}

/** Câu query cho GET /events/{slug}/resale: { show, tier, sort, partial } (bỏ giá trị rỗng) */
export function resaleQuery({ show, tier, sort, partial } = {}) {
  const q = new URLSearchParams()
  if (show) q.set('show', show)
  if (tier) q.set('tier', tier)
  if (sort && sort !== 'price_asc') q.set('sort', sort)
  if (partial) q.set('partial', 'true')
  const s = q.toString()
  return s ? `?${s}` : ''
}

/** Trang vé bán lại của một sự kiện (mua lại: holdResale ở services/checkout rồi luồng /dat-ve/:orderId/*) */
export function useEventResale(slug, filters) {
  const path = slug ? `/events/${encodeURIComponent(slug)}/resale${resaleQuery(filters)}` : null
  const { data, loading, error, reload } = useGet(path)
  return { data, loading, error, reload }
}

/** Màu thẻ khi hạng vé không có màu (sự kiện bán theo loại vé): cố định theo mã hạng */
const PALETTE = ['#3b7dd8', '#e0533d', '#2f9e6b', '#f2b705', '#8e5bd8', '#e07ab0', '#3fb7c4']
export function tierColor(tier) {
  if (tier?.color) return tier.color
  const id = String(tier?.id ?? '')
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return PALETTE[h % PALETTE.length]
}

/** Giá nhập dạng chữ → số (bỏ dấu chấm, khoảng trắng) */
export const toPrice = (v) => Number(String(v ?? '').replace(/\D/g, '')) || 0

/** Kiểm tra giá bán lại giống máy chủ → câu lỗi hoặc '' */
export function priceError(price, face) {
  if (!price) return tx('Nhập giá bán mỗi vé')
  if (price < 10000) return tx('Giá bán lại tối thiểu 10.000 ₫')
  if (price > face) return tx('Giá bán lại không được cao hơn giá gốc {{face}} ₫', { face: face.toLocaleString('vi-VN') })
  return ''
}
