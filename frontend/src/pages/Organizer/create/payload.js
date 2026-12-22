/* ==========================================================================
   WIZARD TẠO / SỬA SỰ KIỆN — hàm thuần (không React)
   Draft (state của 4 bước) ⇄ JSON của POST / PATCH /api/organizer/events (backend migration 0009)
   ========================================================================== */
import { TIER_MAX_PER_ORDER } from '@/constants/rules'

export const MAX_TIERS = 8

/** "2.500.000" / "2500000" / 2500000 → 2500000 (rỗng → 0) */
export const toInt = (v) => Number(String(v ?? '').replace(/\D/g, '')) || 0

/** Mẫu mô tả điền sẵn (như Ticketbox) — phần trong [ngoặc vuông] phải được thay bằng nội dung thật */
export const DESCRIPTION_TEMPLATE = [
  'Giới thiệu sự kiện:',
  '[Tóm tắt ngắn gọn về sự kiện: nội dung chính, điểm đặc sắc nhất và lý do người tham gia không nên bỏ lỡ]',
  '',
  'Chi tiết sự kiện:',
  '- Chương trình chính: [Liệt kê những hoạt động nổi bật: các phần trình diễn, khách mời đặc biệt, lịch trình các tiết mục cụ thể nếu có]',
  '- Khách mời: [Thông tin về các khách mời đặc biệt, nghệ sĩ, diễn giả sẽ tham gia và những gì họ mang lại cho sự kiện]',
  '- Trải nghiệm đặc biệt: [Workshop, khu trải nghiệm, photo booth, khu check-in hay quà tặng dành riêng cho người tham dự]',
  '',
  'Điều khoản và điều kiện:',
  '[Điều khoản của sự kiện, lưu ý về trẻ em, lưu ý về hoá đơn VAT]',
].join('\n')

/** Mẫu còn chỗ chưa thay: "[...]" dài từ 10 ký tự (tránh bắt nhầm "[1]" hay "[VIP]" do BTC tự viết) */
import { questionErrors } from './questions'
import { MAX_DESCRIPTION, contentStats, contentText, parseContent, serializeContent } from './contentBlocks'

const TEMPLATE_HOLE = /\[[^\]\n]{10,}\]/

export const emptyTier = () => ({ name: '', price: '', quantity: '', maxPerOrder: String(TIER_MAX_PER_ORDER), perks: '' })

export function emptyDraft() {
  return {
    posterUrl: null, bannerUrl: null, introImages: [],
    title: '', category: 'nhac-song', isOnline: false, city: '', venue: '', address: '', description: DESCRIPTION_TEMPLATE, content: parseContent(DESCRIPTION_TEMPLATE, []),
    provinceCode: null, wardCode: null, street: '',
    date: '', startTime: '19:30', endTime: '22:00',
    seating: { layout: 'list', mapId: null, prices: {}, perks: {} },
    tiers: [{ ...emptyTier(), name: 'Vé thường' }],
    saleStart: '', saleEnd: '', terms: '',
    questions: null, // bảng câu hỏi khi đặt vé: null = chưa đụng tới → không gửi gì (xem EventWizard.submit)
    payout: { bankName: '', accountNumber: '', accountHolder: '', branch: '' },
    organizer: { orgName: '', description: '', logoUrl: null },
  }
}

/** Bản nháp đã lưu (localStorage/sessionStorage) có thể chưa có `content` (lưu trước khi có trình soạn xen kẽ chữ-ảnh): dựng từ description + introImages cũ */
export function mergeDraft(base = {}) {
  const d = { ...emptyDraft(), ...base }
  if (base.content) return d
  const content = parseContent(d.description, d.introImages)
  return { ...d, content, description: serializeContent(content), introImages: [] }
}
/** detail.form của GET /organizer/events/{id} (+ payout và hồ sơ đã lưu của Ban tổ chức) → Draft */
export function draftFromForm(form, payout, organizer) {
  const str = (v) => (v === null || v === undefined ? '' : String(v))
  // Ảnh giới thiệu cũ (introImages) + mô tả chữ → các khối xen kẽ; từ đây ảnh nằm trong mô tả, introImages để trống
  const content = parseContent(str(form.description), Array.isArray(form.introImages) ? form.introImages : [])
  return {
    posterUrl: form.posterUrl ?? null, bannerUrl: form.bannerUrl ?? null, introImages: [],
    title: str(form.title), category: form.category || 'nhac-song', isOnline: Boolean(form.isOnline),
    city: str(form.city), venue: str(form.venue), address: str(form.address), description: serializeContent(content), content,
    provinceCode: form.provinceCode ?? null, wardCode: form.wardCode ?? null, street: str(form.street),
    date: str(form.date), startTime: str(form.startTime), endTime: str(form.endTime),
    seating: {
      layout: form.layout || 'list',
      mapId: form.mapId ?? null,
      prices: Object.fromEntries(Object.entries(form.prices || {}).map(([k, v]) => [k, String(v)])),
      perks: { ...(form.perks || {}) },
    },
    tiers: (form.tiers || []).map((t) => ({
      id: t.id, name: str(t.name), price: str(t.price), quantity: str(t.quantity), perks: str(t.perks),
      maxPerOrder: str(t.maxPerOrder ?? TIER_MAX_PER_ORDER), sold: t.sold || 0,
    })),
    saleStart: str(form.saleStart), saleEnd: str(form.saleEnd), terms: str(form.terms),
    questions: null, // câu hỏi đã lưu được QuestionsEditor tải riêng (GET /organizer/events/{id}/questions)
    payout: {
      bankName: str(payout?.bankName), accountNumber: str(payout?.accountNumber),
      accountHolder: str(payout?.accountHolder), branch: str(payout?.branch),
    },
    organizer: { orgName: str(organizer?.orgName), description: str(organizer?.description), logoUrl: organizer?.logoUrl ?? null },
  }
}

/** Draft → body JSON của API (chỉ các khoá backend nhận) */
export function buildPayload(d) {
  const list = d.seating.layout === 'list'
  const p = d.payout
  const hasPayout = [p.bankName, p.accountNumber, p.accountHolder].some((v) => v.trim())
  // Có tỉnh (Offline): gửi mã + số nhà, máy chủ tự suy ra city / address; sự kiện cũ không có tỉnh: gửi city / address chữ
  const located = !d.isOnline && d.provinceCode != null
  const org = d.organizer
  return {
    title: d.title.trim(), category: d.category, city: d.isOnline || located ? '' : d.city.trim(), venue: d.venue.trim(),
    address: located ? '' : d.address.trim(),
    ...(located ? { provinceCode: d.provinceCode, wardCode: d.wardCode, street: d.street.trim() } : {}),
    ...(org?.orgName.trim() ? { organizer: { orgName: org.orgName.trim(), description: org.description.trim(), logoUrl: org.logoUrl } } : {}), date: d.date, startTime: d.startTime, endTime: d.endTime, description: d.description.trim(),
    saleStart: d.saleStart, saleEnd: d.saleEnd, terms: d.terms.trim(),
    posterUrl: d.posterUrl, bannerUrl: d.bannerUrl, introImages: d.introImages, isOnline: d.isOnline,
    layout: d.seating.layout,
    ...(list
      ? {}
      : { mapId: d.seating.mapId, prices: Object.fromEntries(Object.entries(d.seating.prices).map(([k, v]) => [k, toInt(v)])),
          perks: Object.fromEntries(Object.entries(d.seating.perks || {}).map(([k, v]) => [k, String(v).trim()])) }),
    tiers: list
      ? d.tiers.map((t) => ({
          ...(t.id ? { id: t.id } : {}), name: t.name.trim(), price: toInt(t.price), quantity: toInt(t.quantity),
          perks: t.perks.trim(), maxPerOrder: toInt(t.maxPerOrder),
        }))
      : [],
    ...(hasPayout
      ? { payout: { bankName: p.bankName.trim(), accountNumber: p.accountNumber.trim(), accountHolder: p.accountHolder.trim(), branch: p.branch.trim() } }
      : {}),
  }
}

const between = (n, lo, hi) => n >= lo && n <= hi

/** Lỗi của MỘT bước (0..3) → { tên ô: câu lỗi }; {} = được sang bước sau. ctx.maps: danh sách sơ đồ (venue-maps) */
export function validateStep(step, d, ctx = {}) {
  const e = {}
  if (step === 0) {
    if (!between(d.title.trim().length, 3, 120)) e.title = 'Nhập tên sự kiện (3–120 ký tự)'
    if (!d.isOnline) {
      // sự kiện cũ (chưa có mã tỉnh) vẫn hợp lệ với city dạng chữ
      if (d.provinceCode == null && d.city.trim().length < 2) e.city = 'Chọn tỉnh / thành phố'
      if (d.provinceCode != null && !between(d.street.trim().length, 2, 80)) e.street = 'Nhập số nhà, tên đường (2–80 ký tự)'
    }
    if (d.venue.trim().length < 2) e.venue = d.isOnline ? 'Nhập nền tảng tổ chức (Zoom, YouTube…)' : 'Nhập địa điểm tổ chức'
    const content = parseContent(d.description, d.introImages) // description luôn được trình soạn giữ đồng bộ với d.content
    const stats = contentStats(content)
    if (TEMPLATE_HOLE.test(contentText(content))) e.description = 'Thay phần trong [ngoặc vuông] bằng nội dung thật'
    else if (stats.textLength < 20 && stats.images === 0) e.description = 'Giới thiệu cần ít nhất 20 ký tự chữ hoặc một ảnh'
    else if (serializeContent(content).length > MAX_DESCRIPTION) e.description = `Phần giới thiệu tối đa ${MAX_DESCRIPTION} ký tự (mỗi ảnh tính ~60 ký tự)`
    if (!between(d.organizer.orgName.trim().length, 2, 80)) e.orgName = 'Nhập tên ban tổ chức (2–80 ký tự)'
    if (d.organizer.description.trim().length > 500) e.orgDescription = 'Thông tin ban tổ chức tối đa 500 ký tự'
  }
  if (step === 1) {
    if (!d.date) e.date = 'Chọn ngày diễn'
    if (!d.startTime || !d.endTime || d.endTime <= d.startTime) e.endTime = 'Giờ kết thúc phải sau giờ bắt đầu'
    if (d.seating.layout === 'list') {
      d.tiers.forEach((t, i) => {
        const ok = between(t.name.trim().length, 1, 60) && between(toInt(t.price), 10000, 100000000) &&
          between(toInt(t.quantity), 1, 100000) && between(toInt(t.maxPerOrder), 1, 10)
        if (!ok) e[`tier-${i}`] = `Loại vé ${i + 1}: nhập tên, giá 10.000–100.000.000 ₫, số lượng 1–100.000, tối đa mỗi đơn 1–10`
      })
    } else if (!d.seating.mapId) {
      e.seating = 'Chọn một sơ đồ'
    } else {
      const map = (ctx.maps || []).find((m) => m.id === d.seating.mapId)
      const bad = (map?.groups || []).filter((g) => !between(toInt(d.seating.prices[g.id]), 10000, 100000000))
      if (bad.length) e.seating = `Nhập giá cho nhóm ${bad.map((g) => g.label).join(', ')} (10.000–100.000.000 ₫)`
    }
  }
  if (step === 2) {
    const show = d.date && d.startTime ? `${d.date}T${d.startTime}` : ''
    if (d.saleStart && show && d.saleStart >= show) e.saleStart = 'Giờ mở bán phải trước giờ diễn'
    if (d.saleEnd && show && d.saleEnd > show) e.saleEnd = 'Giờ đóng bán không được muộn hơn giờ diễn'
    else if (d.saleEnd && d.saleStart && d.saleEnd <= d.saleStart) e.saleEnd = 'Giờ đóng bán phải sau giờ mở bán'
    if (d.terms.trim().length > 4000) e.terms = 'Điều khoản tối đa 4000 ký tự'
    const qe = d.questions ? questionErrors(d.questions) : ''
    if (qe) e.questions = qe
  }
  if (step === 3) {
    const p = d.payout
    if (!between(p.bankName.trim().length, 2, 60)) e.bankName = 'Vui lòng nhập tên ngân hàng'
    if (!/^\d{6,20}$/.test(p.accountNumber.trim())) e.accountNumber = 'Số tài khoản chỉ gồm 6–20 chữ số'
    if (!between(p.accountHolder.trim().length, 2, 60)) e.accountHolder = 'Vui lòng nhập tên chủ tài khoản'
    if (p.branch.trim().length > 60) e.branch = 'Chi nhánh tối đa 60 ký tự'
  }
  return e
}
