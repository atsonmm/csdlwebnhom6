/* Thiết lập chung cho test giao diện (Vitest + Testing Library) */
// Ngày giờ hiển thị theo giờ Việt Nam (các hàm định dạng dùng giờ địa phương)
process.env.TZ = 'Asia/Ho_Chi_Minh'

import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.localStorage.clear() // bản nháp form (useDraftState) không được rò sang test khác
  window.sessionStorage.clear()
})

// jsdom không có các API trình duyệt mà Swiper / ScrollRow dùng → giả lập tối thiểu
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false, media: query, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false,
  })
}
for (const name of ['ResizeObserver', 'IntersectionObserver']) {
  if (!window[name]) {
    window[name] = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
}
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
window.scrollTo = () => {}

import '@/i18n' // khởi tạo i18n (mặc định tiếng Việt) cho các component dùng t()
