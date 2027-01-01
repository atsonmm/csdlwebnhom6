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

/** Vẽ vé lên canvas: tính hết vị trí trước để biết chiều cao, rồi mới vẽ */
export function drawTicket(canvas, order, ticket, t) {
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
  write(order.title, serif(64), INK, 72)
  y += 12
  for (const [label, value] of ticketRows(order, ticket, t)) {
    y += 20
    write(label, sans(26), MUTED, 32)
    write(value, sans(36, 600), INK, 46)
  }
  y += 44
  const cut = y
  y += 24
  const { modules } = QRCodeLib.create(String(ticket.code), { errorCorrectionLevel: 'M' })
  const cell = Math.floor(780 / (modules.size + QUIET * 2)) // số nguyên: ô vuông sắc nét, dễ quét
  const box = cell * (modules.size + QUIET * 2)
  const qr = { x: Math.round((WIDTH - box) / 2) + cell * QUIET, y: y + cell * QUIET }
  y += box
  write(ticket.code, sans(64, 700), INK, 64, true)
  y += 20
  write(t('Mã chỉ vào cổng được một lần. Không chia sẻ cho người khác.'), sans(28), MUTED, 40, true)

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

/** Tạo ảnh PNG của vé và lưu về máy (ve-<mã vé>.png). Không tạo được → ném lỗi */
export async function downloadTicketImage(order, ticket, t) {
  await document.fonts?.ready // đợi font của trang, không thì ảnh ra font mặc định
  const canvas = document.createElement('canvas')
  drawTicket(canvas, order, ticket, t)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('toBlob: null')
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `ve-${ticket.code}.png`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000) // Safari cần thời gian đọc ảnh trước khi bỏ địa chỉ tạm
}
