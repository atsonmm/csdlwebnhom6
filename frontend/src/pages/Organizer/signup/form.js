import { BANKS } from '@/constants/banks'
import { isEmail, personError } from '@/utils/validators'
/* Dữ liệu và kiểm tra của hồ sơ đăng ký Ban tổ chức (4 bước). Máy chủ kiểm tra lại đúng các quy tắc này. */
export const STEPS = ['Đơn vị', 'Liên hệ', 'Nhận tiền', 'Xác nhận']
export const DESCRIPTION_MIN = 30
export const DESCRIPTION_MAX = 500
export const TERMS_PATH = '/dieu-khoan-ban-to-chuc'

const TAX_RE = /^\d{10}(-\d{3})?$/
const WEB_RE = /^https?:\/\/[^\s/]+\.[^\s/]{2,}(\/\S*)?$/i
const PHONE_RE = /^0(3|5|7|8|9)\d{8}$/

export const normalizePhone = (v) => v.replace(/[\s.-]/g, '').replace(/^\+84/, '0')
const between = (v, low, high) => v.trim().length >= low && v.trim().length <= high

/** Form trống, hoặc điền sẵn từ hồ sơ cũ bị trả lại */
export function emptyForm(user, old) {
  return {
    kind: old?.kind || 'company',
    orgName: old?.orgName || '',
    taxCode: old?.taxCode || '',
    category: old?.category || '',
    description: old?.description || '',
    website: old?.website || '',
    logoUrl: old?.logoUrl || null,
    contactName: old?.contactName || user.name || '',
    contactTitle: old?.contactTitle || '',
    phone: old?.phone || user.phone || '',
    email: old?.email || user.email || '',
    provinceCode: old?.provinceCode ?? null,
    address: old?.address || '',
    payout: {
      bankName: old?.payout.bankName || '',
      accountNumber: old?.payout.accountNumber || '',
      accountHolder: old?.payout.accountHolder || '',
      branch: old?.payout.branch || '',
    },
  }
}

/** Lỗi của một bước: { tên ô: câu báo } — rỗng là đạt */
export function validateStep(step, d) {
  const e = {}
  if (step === 0) {
    if (!between(d.orgName, 2, 80)) e.orgName = 'Nhập tên đơn vị, từ 2 đến 80 ký tự'
    if (d.kind === 'company' && !TAX_RE.test(d.taxCode.trim())) e.taxCode = 'Mã số thuế gồm 10 chữ số, hoặc 10 chữ số kèm -XXX của chi nhánh'
    if (!d.category) e.category = 'Chọn lĩnh vực bạn tổ chức nhiều nhất'
    if (!between(d.description, DESCRIPTION_MIN, DESCRIPTION_MAX)) e.description = `Giới thiệu cần từ ${DESCRIPTION_MIN} đến ${DESCRIPTION_MAX} ký tự`
    if (d.website.trim() && !WEB_RE.test(d.website.trim())) e.website = 'Địa chỉ cần bắt đầu bằng http:// hoặc https://'
  } else if (step === 1) {
    const nameError = personError(d.contactName, 'Nhập họ tên người đại diện')
    if (nameError) e.contactName = nameError
    if (!PHONE_RE.test(normalizePhone(d.phone))) e.phone = 'Số điện thoại chưa đúng, ví dụ 0912345678'
    if (!isEmail(d.email)) e.email = 'Email chưa đúng, ví dụ lienhe@congty.vn'
    if (d.provinceCode == null) e.provinceCode = 'Chọn tỉnh / thành phố'
    if (!between(d.address, 5, 200)) e.address = 'Nhập địa chỉ, từ 5 ký tự'
  } else if (step === 2) {
    const p = d.payout
    if (!BANKS.includes(p.bankName)) e.bankName = 'Chọn ngân hàng trong danh sách'
    if (!/^\d{6,20}$/.test(p.accountNumber.replace(/\s/g, ''))) e.accountNumber = 'Số tài khoản gồm 6–20 chữ số'
    if (!between(p.accountHolder, 2, 60)) e.accountHolder = 'Nhập tên chủ tài khoản'
  }
  return e
}

/** Câu lỗi của máy chủ → bước chứa ô sai */
export function stepOfError(message) {
  if (/ngân hàng|tài khoản chỉ|chủ tài khoản|Chi nhánh/i.test(message)) return 2
  if (/đại diện|Chức vụ|điện thoại|Email|tỉnh|địa chỉ \(/i.test(message)) return 1
  if (/Điều khoản|đang chờ duyệt|đã là Ban/i.test(message)) return 3
  return 0
}

export const toBody = (d, acceptTerms) => ({
  ...d,
  taxCode: d.kind === 'company' ? d.taxCode.trim() : '',
  payout: { ...d.payout, accountNumber: d.payout.accountNumber.replace(/\s/g, '') },
  acceptTerms,
})
