import { describe, expect, test } from 'vitest'
import { DESCRIPTION_TEMPLATE, buildPayload, draftFromForm, emptyDraft, validateStep } from './payload'
import { DEFAULT_TERMS, newQuestion } from './questions'

const MAP = { id: 'arena', kind: 'zones', groups: [{ id: 'fanzone', label: 'FANZONE' }, { id: 'ga1', label: 'GA 1' }] }

const FORM = {
  title: 'Đêm Nhạc Wizard', category: 'nhac-song', city: 'Hà Nội', venue: 'Nhà hát Lớn', address: '1 Tràng Tiền',
  date: '2026-12-20', startTime: '19:30', endTime: '22:00', description: 'Một đêm nhạc dài hơn hai mươi ký tự.',
  saleStart: '2026-12-01T09:00', saleEnd: '2026-12-19T23:00', layout: 'list', mapId: null, prices: null,
  posterUrl: '/api/uploads/' + 'a'.repeat(32) + '.jpg', bannerUrl: null, isOnline: false, terms: 'Không hoàn vé.',
  tiers: [{ id: 've-1', name: 'VIP', price: 500000, quantity: 20, perks: 'Ghế đầu', maxPerOrder: 4, sold: 3 }],
}
const PAYOUT = { bankName: 'Vietcombank', accountNumber: '0123456789', accountHolder: 'CONG TY', branch: null }

const filled = () => ({
  ...emptyDraft(),
  title: 'Đêm Nhạc Wizard', city: 'Hà Nội', venue: 'Nhà hát Lớn', description: 'Một đêm nhạc dài hơn hai mươi ký tự.',
  date: '2026-12-20', tiers: [{ name: 'GA', price: '200.000', quantity: '100', maxPerOrder: '6', perks: '' }],
  payout: { bankName: 'VCB', accountNumber: '0123456789', accountHolder: 'CONG TY', branch: '' },
  organizer: { orgName: 'Công ty ABC', description: '', logoUrl: null },
})

describe('buildPayload', () => {
  test('form → draft → payload keeps every API field and the tier id', () => {
    const body = buildPayload(draftFromForm(FORM, PAYOUT))
    expect(body).toMatchObject({
      title: FORM.title, category: 'nhac-song', city: 'Hà Nội', venue: 'Nhà hát Lớn', address: '1 Tràng Tiền',
      date: '2026-12-20', startTime: '19:30', endTime: '22:00', description: FORM.description,
      saleStart: '2026-12-01T09:00', saleEnd: '2026-12-19T23:00', layout: 'list',
      posterUrl: FORM.posterUrl, bannerUrl: null, isOnline: false, terms: 'Không hoàn vé.',
      payout: { bankName: 'Vietcombank', accountNumber: '0123456789', accountHolder: 'CONG TY', branch: '' },
    })
    expect(body.tiers).toEqual([{ id: 've-1', name: 'VIP', price: 500000, quantity: 20, perks: 'Ghế đầu', maxPerOrder: 4 }])
  })

  test('money with dots becomes a number; new tier has no id', () => {
    expect(buildPayload(filled()).tiers).toEqual([{ name: 'GA', price: 200000, quantity: 100, perks: '', maxPerOrder: 6 }])
  })

  test('map layout sends mapId + numeric prices and no tiers', () => {
    const d = { ...filled(), seating: { layout: 'zones', mapId: 'arena', prices: { fanzone: '2.500.000', ga1: '900000' } } }
    expect(buildPayload(d)).toMatchObject({ layout: 'zones', mapId: 'arena', prices: { fanzone: 2500000, ga1: 900000 }, tiers: [] })
  })

  test('online event sends empty city (server fills "Online")', () => {
    expect(buildPayload({ ...filled(), isOnline: true, city: 'Hà Nội' })).toMatchObject({ isOnline: true, city: '' })
  })

  test('empty payout is not sent', () => {
    const d = { ...filled(), payout: { bankName: '', accountNumber: '', accountHolder: '', branch: '' } }
    expect(buildPayload(d)).not.toHaveProperty('payout')
  })
})

describe('validateStep', () => {
  test('step 1: title, place and description', () => {
    expect(validateStep(0, emptyDraft())).toEqual({
      title: 'Nhập tên sự kiện (3–120 ký tự)',
      city: 'Chọn tỉnh / thành phố',
      venue: 'Nhập địa điểm tổ chức',
      description: 'Thay phần trong [ngoặc vuông] bằng nội dung thật',
      orgName: 'Nhập tên ban tổ chức (2–80 ký tự)',
    })
    expect(validateStep(0, { ...filled(), isOnline: true, title: 'abc', venue: '', description: 'x'.repeat(20) })).toEqual({
      venue: 'Nhập nền tảng tổ chức (Zoom, YouTube…)',
    })
    expect(validateStep(0, filled())).toEqual({})
  })

  test('step 2: date, times and tier rows', () => {
    const d = { ...filled(), date: '', endTime: '19:00', tiers: [{ name: '', price: '5000', quantity: '0', maxPerOrder: '30', perks: '' }] }
    expect(validateStep(1, d)).toEqual({
      date: 'Chọn ngày diễn',
      endTime: 'Giờ kết thúc phải sau giờ bắt đầu',
      'tier-0': 'Loại vé 1: nhập tên, giá 10.000–100.000.000 ₫, số lượng 1–100.000, tối đa mỗi đơn 1–10',
    })
    expect(validateStep(1, filled())).toEqual({})
    // 2026-11-11: hạn mức 1–10 (khớp backend) — 11 bị chặn ngay ở bước này, 10 hợp lệ
    expect(validateStep(1, { ...filled(), tiers: filled().tiers.map((t) => ({ ...t, maxPerOrder: '11' })) })['tier-0']).toMatch('1–10')
    expect(validateStep(1, { ...filled(), tiers: filled().tiers.map((t) => ({ ...t, maxPerOrder: '10' })) })).toEqual({})
  })

  test('step 2: map needs a price for every group', () => {
    const d = { ...filled(), seating: { layout: 'zones', mapId: 'arena', prices: { fanzone: '100000' } } }
    expect(validateStep(1, d, { maps: [MAP] })).toEqual({ seating: 'Nhập giá cho nhóm GA 1 (10.000–100.000.000 ₫)' })
    expect(validateStep(1, { ...d, seating: { layout: 'zones', mapId: null, prices: {} } }, { maps: [MAP] })).toEqual({ seating: 'Chọn một sơ đồ' })
  })

  test('step 3: sale window and terms length', () => {
    expect(validateStep(2, { ...filled(), saleStart: '2026-12-10T09:00', saleEnd: '2026-12-09T09:00' })).toEqual({ saleEnd: 'Giờ đóng bán phải sau giờ mở bán' })
    expect(validateStep(2, { ...filled(), saleEnd: '2026-12-20T20:00' })).toEqual({ saleEnd: 'Giờ đóng bán không được muộn hơn giờ diễn' })
    expect(validateStep(2, { ...filled(), saleStart: '2026-12-20T19:30' })).toEqual({ saleStart: 'Giờ mở bán phải trước giờ diễn' })
    expect(validateStep(2, { ...filled(), terms: 'x'.repeat(4001) })).toEqual({ terms: 'Điều khoản tối đa 4000 ký tự' })
  })

  test('step 4: bank info', () => {
    const d = { ...filled(), payout: { bankName: 'V', accountNumber: '12ab', accountHolder: '', branch: 'x'.repeat(61) } }
    expect(validateStep(3, d)).toEqual({
      bankName: 'Vui lòng nhập tên ngân hàng',
      accountNumber: 'Số tài khoản chỉ gồm 6–20 chữ số',
      accountHolder: 'Vui lòng nhập tên chủ tài khoản',
      branch: 'Chi nhánh tối đa 60 ký tự',
    })
    expect(validateStep(3, filled())).toEqual({})
  })
})

describe('bước 1 chi tiết (migration 0010)', () => {
  const located = () => ({ ...filled(), city: '', provinceCode: 1, wardCode: 70, street: '1 Tràng Tiền' })

  test('new draft is prefilled with the description template', () => {
    expect(emptyDraft().description).toBe(DESCRIPTION_TEMPLATE)
    expect(DESCRIPTION_TEMPLATE).toContain('Giới thiệu sự kiện:')
    expect(DESCRIPTION_TEMPLATE).toContain('Chi tiết sự kiện:')
    expect(DESCRIPTION_TEMPLATE).toContain('Điều khoản và điều kiện:')
  })

  test('payload with a province sends codes + street, not city/address', () => {
    const body = buildPayload(located())
    expect(body).toMatchObject({ provinceCode: 1, wardCode: 70, street: '1 Tràng Tiền' })
    expect(body.city).toBe('')
    expect(body.address).toBe('')
  })

  test('legacy event (no province) keeps sending city/address and no codes', () => {
    const body = buildPayload({ ...filled(), address: 'Đồi Robin' })
    expect(body).toMatchObject({ city: 'Hà Nội', address: 'Đồi Robin' })
    expect(body).not.toHaveProperty('provinceCode')
  })

  test('online payload has no location codes', () => {
    expect(buildPayload({ ...located(), isOnline: true })).not.toHaveProperty('provinceCode')
  })

  test('organizer block is sent with trimmed values', () => {
    const d = { ...located(), organizer: { orgName: ' Công ty ABC ', description: ' Hoà nhạc ', logoUrl: '/api/uploads/x.png' } }
    expect(buildPayload(d).organizer).toEqual({ orgName: 'Công ty ABC', description: 'Hoà nhạc', logoUrl: '/api/uploads/x.png' })
  })

  test('draftFromForm reads codes, street and the saved organizer profile', () => {
    const d = draftFromForm({ ...FORM, provinceCode: 1, wardCode: 70, street: '1 Tràng Tiền' }, PAYOUT,
      { orgName: 'Công ty ABC', description: null, logoUrl: null })
    expect(d).toMatchObject({ provinceCode: 1, wardCode: 70, street: '1 Tràng Tiền', organizer: { orgName: 'Công ty ABC', description: '', logoUrl: null } })
  })

  test('step 1 validation: street with a province, organizer info length', () => {
    expect(validateStep(0, { ...located(), street: 'x' })).toEqual({ street: 'Nhập số nhà, tên đường (2–80 ký tự)' })
    expect(validateStep(0, { ...located(), organizer: { orgName: 'Công ty ABC', description: 'x'.repeat(501), logoUrl: null } }))
      .toEqual({ orgDescription: 'Thông tin ban tổ chức tối đa 500 ký tự' })
    expect(validateStep(0, located())).toEqual({})
  })
})

describe('questions draft', () => {
  test('a draft starts with questions = null (untouched: nothing is saved to the server)', () => {
    expect(emptyDraft().questions).toBeNull()
    expect(draftFromForm(FORM, PAYOUT).questions).toBeNull()
  })

  test('validateStep(2) reports a bad question list under questions', () => {
    const bad = { ...newQuestion(), kind: 'choice', label: 'Đi cùng ai?', optionsText: 'Chỉ một' }
    expect(validateStep(2, { ...filled(), questions: [DEFAULT_TERMS, bad] }))
      .toEqual({ questions: 'Câu hỏi 2: cần 2–8 lựa chọn khác nhau, mỗi lựa chọn một dòng' })
    expect(validateStep(2, { ...filled(), questions: [DEFAULT_TERMS] })).toEqual({})
  })

  test('buildPayload never carries the questions (they have their own endpoint)', () => {
    expect(buildPayload({ ...filled(), questions: [DEFAULT_TERMS] })).not.toHaveProperty('questions')
  })
})
