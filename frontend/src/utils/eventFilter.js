import { categories } from '@/constants/navigation'

/** Bộ lọc → địa chỉ trang danh sách: { category } → /su-kien?danh-muc=…, { query } → /su-kien?q=… ; không lọc gì → /su-kien (tất cả sự kiện) */
export function eventListPath({ category, query } = {}) {
  if (category) return `/su-kien?${new URLSearchParams({ 'danh-muc': category })}`
  if (query) return `/su-kien?${new URLSearchParams({ q: query })}`
  return '/su-kien'
}

/** Địa chỉ → bộ lọc. Danh mục lạ (gõ tay, link hỏng) coi như không chọn; có danh mục thì bỏ qua từ khoá */
export function readEventFilter(params) {
  const id = params.get('danh-muc')
  const category = categories.some((c) => c.id === id) ? id : null
  return { category, query: category ? '' : (params.get('q') || '').trim() }
}
