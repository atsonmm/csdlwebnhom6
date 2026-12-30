import { tx } from '@/i18n'
/* Kiểm tra phía giao diện cho bước Bảng câu hỏi — máy chủ vẫn kiểm lại (services/booking.py: validate_buyer_info) */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const PHONE_RE = /^(0|\+84)(3|5|7|8|9)\d{8}$/

/** { name, email, phone } → lỗi từng ô ('' = hợp lệ) */
export const buyerErrors = (buyer) => ({
  name: buyer.name.trim().length < 2 ? tx('Vui lòng nhập họ và tên') : '',
  email: EMAIL_RE.test(buyer.email.trim()) ? '' : tx('Email nhận vé không hợp lệ'),
  phone: PHONE_RE.test(buyer.phone.replace(/\s/g, '')) ? '' : tx('Số điện thoại không hợp lệ'),
})

/** Câu "Điều khoản và điều kiện" có sẵn ở mọi sự kiện: không hỏi ở Bảng câu hỏi, khách tích đồng ý một lần ở bước Thanh toán */
export const TERMS_QUESTION = 'terms'

/** Các câu hỏi bắt buộc chưa có câu trả lời (câu trả lời rỗng / chỉ khoảng trắng = chưa trả lời) */
export const missingAnswers = (questions, answers) =>
  questions.filter((q) => {
    const v = answers[q.id]
    return q.required && (Array.isArray(v) ? v.length === 0 : !(v ?? '').trim())
  })
