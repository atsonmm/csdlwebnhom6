import { normalizeVi } from '@/utils/utils'

/* Từ khoá đã tìm, mới nhất trước — chỉ nằm trên trình duyệt này, không gửi lên máy chủ.
   Trình duyệt chặn lưu trữ thì coi như không có lịch sử. */
const KEY = 'search.recent'
const MAX = 5

export function readSearches() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY))
    return Array.isArray(list) ? list.filter((s) => typeof s === 'string' && s).slice(0, MAX) : []
  } catch {
    return []
  }
}

function write(list) {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list))
    else localStorage.removeItem(KEY)
  } catch {
    /* không lưu được thì thôi */
  }
  return list
}

const without = (text) => readSearches().filter((s) => normalizeVi(s) !== normalizeVi(text))

/** Tìm lại từ cũ (khác hoa thường, dấu cũng coi là một) → đưa lên đầu */
export const addSearch = (text) => write([text, ...without(text)].slice(0, MAX))
export const removeSearch = (text) => write(without(text))
export const clearSearches = () => write([])
