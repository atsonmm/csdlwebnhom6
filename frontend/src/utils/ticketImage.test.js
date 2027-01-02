import { afterEach, expect, test, vi } from 'vitest'
import { customerOrder } from '@/test/customerOrder'
import { downloadTicketImage, drawTicket, savableTickets, savePaymentImage, wrapText } from './ticketImage'

const t = (s) => s
const k = customerOrder().tickets[0]
/** ctx giả: mỗi ký tự rộng 20px, ghi lại chữ đã vẽ */
const fakeCtx = () => ({ measureText: (s) => ({ width: s.length * 20 }), fillText: vi.fn(), fillRect: vi.fn() })

afterEach(() => {
  vi.restoreAllMocks()
})

test('only tickets that still work at the gate can be saved', () => {
  const tickets = [k, { ...k, code: 'B', checkedInAt: '2026-11-08T19:05:00+07:00' }, { ...k, code: 'C', transferredAt: '2026-11-08T19:05:00+07:00' },
    { ...k, code: 'D', resale: { status: 'listed' } }, { ...k, code: 'E', resale: { status: 'cancelled' } }]
  expect(savableTickets(customerOrder({ tickets })).map((x) => x.code)).toEqual([k.code, 'E'])
  expect(savableTickets(customerOrder({ status: 'refunded' }))).toEqual([])
  expect(savableTickets(customerOrder({ isOnline: true }))).toEqual([])
  expect(savableTickets(customerOrder({ start: '2020-01-01T19:30:00+07:00' }))).toEqual([])
})

test('long text wraps by words', () => {
  expect(wrapText(fakeCtx(), 'một hai ba bốn', 140)).toEqual(['một hai', 'ba bốn'])
})

test('the picture carries event, time, venue, type, seat and code', () => {
  const ctx = fakeCtx()
  const canvas = { getContext: () => ctx }
  drawTicket(canvas, customerOrder(), { ...k, seat: 'A12' }, t)
  const written = ctx.fillText.mock.calls.map((c) => c[0]).join(' ')
  for (const s of ['Đêm Nhạc Đang Bán', '19:30 – 22:00', 'Nhà hát Lớn', 'VIP', 'A12', k.code]) expect(written).toContain(s)
  const bottom = Math.max(...ctx.fillText.mock.calls.map((c) => c[2]))
  expect(canvas.height).toBeGreaterThan(bottom) // chữ không bị cắt ở mép dưới
})

test('saves a PNG named after the ticket code; no picture → error', async () => {
  const ctx = fakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx)
  const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob(['x'])))
  URL.createObjectURL = vi.fn(() => 'blob:ve')
  URL.revokeObjectURL = vi.fn()
  let saved
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
    saved = [this.download, this.href]
  })
  await downloadTicketImage(customerOrder(), k, t)
  expect(saved).toEqual([`ve-${k.code}.png`, 'blob:ve'])
  toBlob.mockImplementation((cb) => cb(null))
  await expect(downloadTicketImage(customerOrder(), k, t)).rejects.toThrow()
})

test('payment QR: downloaded normally, shared to the photo library on iPhone', async () => {
  const ctx = fakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob(['x'])))
  URL.createObjectURL = vi.fn(() => 'blob:qr')
  URL.revokeObjectURL = vi.fn()
  const saved = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
    saved.push(this.download)
  })
  const info = { memo: 'TN1', title: 'Chuyển khoản', rows: [['Số tiền', '5.000 ₫'], ['Nội dung', 'TN1']], qr: '000201', foot: 'Chuyển một lần' }
  expect(await savePaymentImage(info)).toBe(true)
  expect(saved).toEqual(['thanh-toan-TN1.png'])
  const written = ctx.fillText.mock.calls.map((c) => c[0])
  for (const s of ['Chuyển khoản', '5.000 ₫', 'TN1', 'Chuyển một lần']) expect(written).toContain(s)
  expect(written).not.toContain('000201') // nội dung mã QR chỉ nằm trong hình

  const share = vi.fn().mockResolvedValue()
  vi.stubGlobal('navigator', { userAgent: 'iPhone', canShare: () => true, share })
  expect(await savePaymentImage(info)).toBe(true)
  expect(share.mock.calls[0][0].files[0].name).toBe('thanh-toan-TN1.png')
  share.mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' }))
  expect(await savePaymentImage(info)).toBe(false) // khách đóng bảng chia sẻ: không phải lỗi
  expect(saved).toHaveLength(1)
  vi.unstubAllGlobals()
})
