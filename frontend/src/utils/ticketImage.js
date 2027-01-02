import QRCodeLib from 'qrcode'
import { formatEventDate, isOver } from './eventFormat.js'

const WIDTH = 1080
const PAD = 72
const INNER = WIDTH - PAD * 2
const QUIET = 4 // viền trắng quanh mã QR, như components/booking/QrCode
const INK = '#17201b'
const MUTED = '#5d6259'
const sans = (size, weight = 400) => `${weight} ${size}px Inter, system-ui, sans-serif`
const serif = (size) => `500 ${size}px Newsreader, Georgia, serif`

/** Đơn đang chờ duyệt hoàn tiền: mọi vé của đơn tạm khoá */
export const waitingRefund = (order) => order.refundRequest?.status === 'pending'

/** Các vé của đơn còn mang tới cổng được: vé còn dùng được, trừ vé online */
export const savableTickets = (order) => (order.isOnline ? [] : usableTickets(order))

/** Các vé còn dùng được (kể cả online): bỏ vé đã qua ngày, đã vào cổng, đã bán lại, đang đăng bán hoặc đang chờ hoàn tiền */
export function usableTickets(order) {
  if (order.status !== 'paid' || isOver(order) || waitingRefund(order)) return []
  return order.tickets.filter((k) => !k.checkedInAt && !k.transferredAt && k.resale?.status !== 'listed')
}

/** Các dòng thông tin trên vé: dùng chung cho ảnh và bản in */
export const ticketRows = (order, ticket, t) => [
  [t('Ngày giờ'), `${order.startTime} – ${order.endTime}, ${formatEventDate(new Date(order.start))}`],
  [t('Địa điểm'), [order.venue, order.address].filter(Boolean).join(', ')],
  [t('Hạng vé'), ticket.name],
  [t('Ghế'), ticket.seat],
  [t('Mã đơn'), order.id],
].filter(([, v]) => v)

/** Ngắt chữ thành nhiều dòng vừa bề ngang (theo font đang đặt ở ctx) */
export function wrapText(ctx, text, width) {
  const lines = []
  let line = ''
  for (const word of String(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > width) {
      lines.push(line)
      line = word
    } else line = next
  }
  return [...lines, line]
}

/** Vẽ vé lên canvas */
export const drawTicket = (canvas, order, ticket, t) =>
  drawCard(canvas, { title: order.title, rows: ticketRows(order, ticket, t), qr: ticket.code, code: ticket.code, foot: t('Mã chỉ vào cổng được một lần. Không chia sẻ cho người khác.') })

/** Vẽ thẻ tiêu đề + các dòng [nhãn, giá trị] + mã QR: tính hết vị trí trước để biết chiều cao, rồi mới vẽ. code: chữ lớn dưới mã QR (không bắt buộc) */
export function drawCard(canvas, { title, rows, qr: content, code, foot }) {
  const ctx = canvas.getContext('2d')
  const texts = []
  let y = PAD
  const write = (text, font, color, lineHeight, center = false) => {
    ctx.font = font
    for (const line of wrapText(ctx, text, INNER)) {
      y += lineHeight
      texts.push({ line, font, color, center, y })
    }
  }

  write('TicketNow', sans(32, 600), MUTED, 32)
  y += 20
  write(title, serif(64), INK, 72)
  y += 12
  for (const [label, value] of rows) {
    y += 20
    write(label, sans(26), MUTED, 32)
    write(value, sans(36, 600), INK, 46)
  }
  y += 44
  const cut = y
  y += 24
  const { modules } = QRCodeLib.create(String(content), { errorCorrectionLevel: 'M' })
  const cell = Math.floor(780 / (modules.size + QUIET * 2)) // số nguyên: ô vuông sắc nét, dễ quét
  const box = cell * (modules.size + QUIET * 2)
  const qr = { x: Math.round((WIDTH - box) / 2) + cell * QUIET, y: y + cell * QUIET }
  y += box
  if (code) write(code, sans(64, 700), INK, 64, true)
  y += 20
  write(foot, sans(28), MUTED, 40, true)

  canvas.width = WIDTH
  canvas.height = y + PAD
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (const s of texts) {
    ctx.font = s.font
    ctx.fillStyle = s.color
    ctx.textAlign = s.center ? 'center' : 'left'
    ctx.fillText(s.line, s.center ? WIDTH / 2 : PAD, s.y, INNER)
  }
  ctx.fillStyle = MUTED
  for (let x = PAD; x < WIDTH - PAD; x += 24) ctx.fillRect(x, cut, 12, 2)
  ctx.fillStyle = INK
  for (let r = 0; r < modules.size; r++) {
    for (let c = 0; c < modules.size; c++) {
      if (modules.get(r, c)) ctx.fillRect(qr.x + c * cell, qr.y + r * cell, cell, cell)
    }
  }
}

/** iPhone / iPad: tải file về thì ảnh nằm trong Tệp, ứng dụng ngân hàng không thấy → mở bảng chia sẻ để lưu vào thư viện ảnh */
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** Ảnh thông tin chuyển khoản. info = { memo, rows, qr, foot }. Trả false nếu khách đóng bảng chia sẻ; không tạo được → ném lỗi */
export async function savePaymentImage({ memo, title, rows, qr, foot }) {
  const blob = await toPng((canvas) => drawCard(canvas, { title, rows, qr, foot }))
  const name = `thanh-toan-${memo}.png`
  const files = [new File([blob], name, { type: 'image/png' })]
  if (isIos() && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files })
    } catch (err) {
      if (err.name === 'AbortError') return false
      throw err
    }
  } else saveBlob(blob, name)
  return true
}

/** Tạo ảnh PNG của vé và lưu về máy (ve-<mã vé>.png). Không tạo được → ném lỗi */
export async function downloadTicketImage(order, ticket, t) {
  saveBlob(await toPng((canvas) => drawTicket(canvas, order, ticket, t)), `ve-${ticket.code}.png`)
}

async function toPng(draw) {
  await document.fonts?.ready // đợi font của trang, không thì ảnh ra font mặc định
  const canvas = document.createElement('canvas')
  draw(canvas)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('toBlob: null')
  return blob
}

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000) // Safari cần thời gian đọc ảnh trước khi bỏ địa chỉ tạm
}
