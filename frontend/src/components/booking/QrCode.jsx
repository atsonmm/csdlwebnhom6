import QRCodeLib from 'qrcode'
import { useTranslation } from 'react-i18next'

/**
 * Mã QR THẬT (chuẩn ISO/IEC 18004, thư viện `qrcode`) — quét được bằng camera ở cổng soát vé.
 * Nội dung mã hoá đúng chuỗi `value` (mã check-in của vé, dạng "K7QF-29XM"): trang soát vé (GateView / QrScanner)
 * gửi nguyên chuỗi đọc được lên POST /api/organizer/checkin.
 * Mức sửa lỗi M (~15 %): vẫn đọc được khi ảnh hơi mờ / màn hình điện thoại loá. Viền trắng 4 ô (quiet zone)
 * theo chuẩn để máy quét nhận ra mã.
 */
const QUIET = 4

export default function QrCode({ value, size = 128, label, className }) {
  const { t } = useTranslation()
  const { modules } = QRCodeLib.create(String(value), { errorCorrectionLevel: 'M' })
  const n = modules.size
  const dim = n + QUIET * 2

  // Gộp các ô đen liền nhau trên cùng một hàng thành một hình chữ nhật → ít phần tử SVG hơn
  const rects = []
  for (let r = 0; r < n; r++) {
    let c = 0
    while (c < n) {
      if (!modules.get(r, c)) {
        c++
        continue
      }
      const start = c
      while (c < n && modules.get(r, c)) c++
      rects.push(<rect key={`${r}-${start}`} x={start + QUIET} y={r + QUIET} width={c - start} height="1" />)
    }
  }

  return (
    <svg
      viewBox={`0 0 ${dim} ${dim}`}
      width={size}
      height={size}
      role="img"
      aria-label={label || t('Mã QR vé {{value}}', { value })}
      data-qr-value={value}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={dim} height={dim} fill="#fff" />
      <g fill="#17201b">{rects}</g>
    </svg>
  )
}
