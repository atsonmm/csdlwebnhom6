/** Quy tắc nhập liệu dùng chung, khớp với backend/app/utils/validators.py. Máy chủ luôn kiểm tra lại. */
const EMAIL_RE = /^(?=.{1,64}@)[a-z0-9_%+-]+(\.[a-z0-9_%+-]+)*@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i

export const isEmail = (v) => v.trim().length <= 254 && EMAIL_RE.test(v.trim())

const count = (v, re) => (v.match(re) || []).length

/** Tên người: chữ cái mọi ngôn ngữ, dấu cách và . ' ’ -; ít nhất 2 chữ cái (không số, emoji, ký hiệu) */
export const isPersonName = (v) => /^[\p{L}\p{M} .'’-]{2,80}$/u.test(v.trim()) && count(v, /\p{L}/gu) >= 2

export const BAD_PERSON = 'Họ và tên chỉ gồm chữ cái, không có số hay ký hiệu'

/** Lỗi của ô họ tên: '' = hợp lệ. blank = câu báo khi còn thiếu */
export const personError = (v, blank) => (v.trim().length < 2 ? blank : isPersonName(v) ? '' : BAD_PERSON)

/** Tên, tiêu đề đọc được: ít nhất n chữ cái hoặc chữ số, không có "từ" dài quá 40 ký tự (WWWW…) */
export const hasWords = (v, n = 2) => count(v, /[\p{L}\p{N}]/gu) >= n && !/\S{41}/.test(v)
