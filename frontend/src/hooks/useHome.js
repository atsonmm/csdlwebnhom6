import { useEffect, useState } from 'react'
import { api } from '@/services/api'

/* Dữ liệu trang chủ (GET /api/home): 9 khu, mỗi khu là danh sách thẻ sự kiện + meta trang trí.
   Mọi section dùng chung MỘT lần gọi API cho mỗi lần tải trang. */
let cache = null

/** Chỉ dùng trong test */
export function resetHomeCache() {
  cache = null
}

function loadHome() {
  if (!cache) {
    cache = api('/home').then((d) => d.sections)
    cache.catch(() => {
      cache = null // lỗi → lần sau thử lại
    })
  }
  return cache
}

/** { sections, loading, error } — sections[key] là mảng thẻ của khu đó */
export function useHome() {
  const [state, setState] = useState({ sections: null, error: null })

  useEffect(() => {
    let alive = true
    loadHome().then(
      (sections) => alive && setState({ sections, error: null }),
      (err) => alive && setState({ sections: null, error: err.message }),
    )
    return () => {
      alive = false
    }
  }, [])

  return { sections: state.sections, loading: !state.sections && !state.error, error: state.error }
}

/** Danh sách thẻ của một khu (rỗng khi đang tải / lỗi) */
export const homeCards = (sections, key) => sections?.[key] ?? []
