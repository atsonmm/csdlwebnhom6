/**
 * Nội dung giới thiệu sự kiện = chuỗi KHỐI xen kẽ: đoạn chữ hoặc ảnh.
 * Lưu trong trường `description` (các đoạn cách nhau bằng dòng trống); mỗi ảnh là một đoạn riêng dạng `![](/api/uploads/<32 hex>.jpg)`.
 * Sự kiện cũ (mô tả chữ + danh sách `introImages`) được đọc thành: các ảnh cũ trước, rồi các đoạn chữ — đúng thứ tự trang sự kiện từng hiển thị.
 */
export const MAX_DESCRIPTION = 4000
/** Số ảnh giới thiệu tối đa mỗi sự kiện (khớp MAX_INTRO_IMAGES của máy chủ). Giao diện không ghi sẵn, chỉ báo khi chạm mức này */
export const MAX_IMAGES = 10

/** Chỉ nhận ảnh do chính sàn upload (khớp quy tắc của máy chủ) — URL ngoài không bao giờ được hiển thị thành ảnh */
export const IMAGE_PARAGRAPH = /^!\[[^\]\n]*\]\((\/api\/uploads\/[0-9a-f]{32}\.(?:jpg|png|webp))\)$/

export const imageMarker = (url) => `![](${url})`

/** Đoạn văn là ảnh hợp lệ → URL, ngược lại null */
export const paragraphImage = (p) => IMAGE_PARAGRAPH.exec(String(p).trim())?.[1] ?? null

let counter = 0
const nextId = () => `blk-${++counter}`
export const textBlock = (text = '') => ({ id: nextId(), type: 'text', text })
export const imageBlock = (url = null) => ({ id: nextId(), type: 'image', url })

/** description (chuỗi) + introImages (sự kiện cũ) → các khối. Luôn có ít nhất một khối. */
export function parseContent(description, introImages = []) {
  const blocks = []
  const seen = new Set()
  for (const url of introImages || []) {
    if (paragraphImage(imageMarker(url)) && !seen.has(url)) {
      seen.add(url)
      blocks.push(imageBlock(url))
    }
  }
  let run = []
  const flush = () => {
    if (run.length) blocks.push(textBlock(run.join('\n\n')))
    run = []
  }
  for (const p of String(description ?? '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)) {
    const url = paragraphImage(p)
    if (url) {
      flush()
      blocks.push(imageBlock(url))
    } else run.push(p)
  }
  flush()
  return blocks.length ? blocks : [textBlock('')]
}

/** các khối → chuỗi description gửi lên máy chủ (bỏ khối rỗng) */
export function serializeContent(blocks) {
  return blocks
    .map((b) => (b.type === 'image' ? (b.url ? imageMarker(b.url) : '') : b.text.trim()))
    .filter(Boolean)
    .join('\n\n')
}

/** Số ký tự chữ (không tính dòng đánh dấu ảnh) và số ảnh — dùng để kiểm tra "đủ nội dung" */
export const contentStats = (blocks) => ({
  textLength: blocks.reduce((n, b) => n + (b.type === 'text' ? b.text.trim().length : 0), 0),
  images: blocks.filter((b) => b.type === 'image' && b.url).length,
})

/** Văn bản thuần của các khối chữ (để kiểm tra chỗ mẫu "[...]" chưa thay) */
export const contentText = (blocks) => blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n')