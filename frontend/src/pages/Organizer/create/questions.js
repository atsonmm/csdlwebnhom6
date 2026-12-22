/* Bảng câu hỏi khi đặt vé — phần thuần (không React) của bộ soạn: mặc định, kiểm tra, đổi sang thân PUT.
   Máy chủ kiểm lại mọi thứ (backend/app/services/questions.py); giới hạn ở đây phải khớp file đó. */
export const MAX_QUESTIONS = 12
export const MAX_LABEL = 200
const MIN_OPTIONS = 2
const MAX_OPTIONS = 8

/** Câu "Điều khoản và điều kiện" luôn có (id 'terms'): sửa được chữ, không xoá, không đổi loại */
export const DEFAULT_TERMS = {
  id: 'terms', kind: 'consent', label: 'Bạn đã đọc và đồng ý Điều khoản và điều kiện của chương trình?', help: '', required: true, options: null,
}

/** Ba mẫu câu hỏi của Ticketbox (+ consent: câu Điều khoản, chỉ dùng cho câu có sẵn) */
export const KIND_LABEL = { text: 'Điền câu trả lời', choice: 'Chọn 1 câu trả lời', multi: 'Chọn nhiều câu trả lời', consent: 'Đồng ý (tick)' }
export const TEMPLATES = ['text', 'choice', 'multi'].map((kind) => ({ kind, label: KIND_LABEL[kind] }))

let seq = 0
/** Câu mới: chưa có id (máy chủ cấp); _key chỉ để React phân biệt các dòng chưa có id */
export const newQuestion = (kind = 'text') => ({ id: undefined, _key: `new-${(seq += 1)}`, kind, label: '', help: '', required: false, options: null })

/** Các dòng gõ trong ô "lựa chọn" → mảng lựa chọn (bỏ dòng trống, cắt khoảng trắng) */
export const optionLines = (q) => (q.optionsText ?? (q.options || []).join('\n')).split('\n').map((s) => s.trim()).filter(Boolean)

/** Lỗi đầu tiên của cả danh sách ('' = hợp lệ) */
export function questionErrors(items) {
  if (items.length > MAX_QUESTIONS) return `Tối đa ${MAX_QUESTIONS} câu hỏi`
  for (let i = 0; i < items.length; i += 1) {
    const q = items[i]
    const at = `Câu hỏi ${i + 1}`
    const label = q.label.trim()
    if (!label) return `${at}: nhập nội dung câu hỏi`
    if (label.length > MAX_LABEL) return `${at}: nội dung tối đa ${MAX_LABEL} ký tự`
    if (q.kind === 'choice' || q.kind === 'multi') {
      const opts = optionLines(q)
      if (opts.length < MIN_OPTIONS || opts.length > MAX_OPTIONS || new Set(opts).size !== opts.length) {
        return `${at}: cần ${MIN_OPTIONS}–${MAX_OPTIONS} lựa chọn khác nhau, mỗi lựa chọn một dòng`
      }
    }
  }
  return ''
}

/** Danh sách trong bộ soạn → thân PUT /organizer/events/{id}/questions (chỉ các trường API nhận) */
export const toPayload = (items) =>
  items.map((q) => ({
    id: q.id, kind: q.kind, label: q.label.trim(), help: (q.help || '').trim(), required: q.required,
    options: q.kind === 'choice' || q.kind === 'multi' ? optionLines(q) : null,
  }))
