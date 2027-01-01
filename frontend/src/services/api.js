import { tx } from '@/i18n'

/** Lỗi trả về từ API, `message` đã là câu tiếng Việt hiển thị được cho người dùng */
export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

/**
 * Gọi API của máy chủ TicketNow (cùng domain, cookie phiên tự gửi kèm).
 * api('/events?limit=5')                                   → GET
 * api('/auth/login', { method: 'POST', body: { ... } })   → POST JSON
 * Lỗi → ném ApiError(message, status); không kết nối được → status 0.
 */
export async function api(path, { method = 'GET', body } = {}) {
  const send = () =>
    fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    })
  let res
  try {
    res = await send()
    // Máy chủ đang đông (nginx 429, cổng chống quá tải 503): chờ rồi tự hỏi lại một lần. Chỉ GET, lệnh ghi thì để khách tự bấm lại.
    // Lệch ngẫu nhiên để hàng trăm trang không cùng quay lại một lúc.
    const wait = Number(res.headers?.get?.('Retry-After'))
    if (method === 'GET' && (res.status === 429 || res.status === 503) && wait > 0 && wait <= 5) {
      await new Promise((done) => setTimeout(done, (wait + Math.random()) * 1000))
      res = await send()
    }
  } catch {
    throw new ApiError(tx('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại nhé.'), 0)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const fallback = res.status >= 500 ? tx('Máy chủ API chưa chạy hoặc đang gặp lỗi.') : tx('Lỗi {{status}}', { status: res.status })
    throw new ApiError(data.error || fallback, res.status)
  }
  return data
}

/**
 * Gửi tệp (multipart/form-data, trường `file`) — chỉ dùng cho POST /api/organizer/upload (ảnh sự kiện) và /api/auth/avatar (ảnh đại diện).
 * upload('/organizer/upload?kind=poster', file) → { url }
 */
export async function upload(path, file) {
  const form = new FormData()
  form.append('file', file)
  let res
  try {
    res = await fetch(`/api${path}`, { method: 'POST', credentials: 'same-origin', body: form })
  } catch {
    throw new ApiError(tx('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại nhé.'), 0)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.error || (res.status === 413 ? tx('Ảnh tối đa 2 MB') : tx('Lỗi {{status}}', { status: res.status })), res.status)
  return data
}