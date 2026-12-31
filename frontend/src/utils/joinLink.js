/** Link đầu tiên trong phần "Link / hướng dẫn tham gia" (chữ Ban tổ chức tự nhập); chỉ nhận http(s), "zoom.us/j/1" → thêm https. Không có → null */
export function joinLink(text) {
  const found = /https?:\/\/[^\s<>"']+/i.exec(text || '')?.[0] ?? /(?<![\w@.:/-])(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>"']+/i.exec(text || '')?.[0]
  if (!found) return null
  const url = found.replace(/[.,;:!?)\]]+$/, '')
  try {
    return new URL(/^https?:/i.test(url) ? url : `https://${url}`).href
  } catch {
    return null
  }
}
