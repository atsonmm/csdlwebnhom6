export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_BYTES = 2 * 1024 * 1024
const MAX_PIXELS = 25_000_000 // khớp MAX_PIXELS của máy chủ (services/uploads.py)
const SIDES = [2400, 1600, 1000]

const BAD_TYPE = 'Chỉ nhận ảnh JPG, PNG hoặc WebP'
const BROKEN = 'Không đọc được ảnh này, tệp có thể bị hỏng. Hãy chọn ảnh khác'

const shrink = (img, max) => {
  const k = Math.min(1, max / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.width * k))
  canvas.height = Math.max(1, Math.round(img.height * k))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // PNG trong suốt → nền trắng
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
}

/** Kiểm tra ảnh trước khi tải lên: sai loại / hỏng → ném Error có câu báo; quá 2 MB hoặc quá nhiều điểm ảnh → tự thu nhỏ */
export async function prepareImage(file) {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error(BAD_TYPE)
  if (typeof createImageBitmap !== 'function') {
    if (file.size > MAX_BYTES) throw new Error('Ảnh tối đa 2 MB')
    return file
  }
  const img = await createImageBitmap(file).catch(() => null)
  if (!img) throw new Error(BROKEN)
  try {
    if (file.size <= MAX_BYTES && img.width * img.height <= MAX_PIXELS) return file
    for (const side of SIDES) {
      const blob = await shrink(img, side)
      if (blob && blob.size <= MAX_BYTES) return new File([blob], 'anh.jpg', { type: 'image/jpeg' })
    }
    throw new Error('Ảnh tối đa 2 MB')
  } finally {
    img.close?.()
  }
}

/** Tệp đầu tiên trong lần dán (Ctrl+V) hoặc thả. Dán từ Word / Excel có cả chữ lẫn ảnh chụp của chữ → coi là chữ */
export function fileFrom(data) {
  if (!data || data.getData?.('text/plain')) return null
  return data.files?.[0] || null
}

/** Thả tệp ra ngoài ô nhận ảnh: trình duyệt sẽ mở tệp đó và làm mất form đang điền → chặn */
export function blockStrayDrops(target = window) {
  const stop = (e) => {
    if (e.defaultPrevented || ![...(e.dataTransfer?.types || [])].includes('Files')) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'none'
  }
  target.addEventListener('dragover', stop)
  target.addEventListener('drop', stop)
}
