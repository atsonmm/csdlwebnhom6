import { useMemo } from 'react'
import { useCountdown } from './useCountdown'

/**
 * Đồng hồ đếm lùi của đơn giữ chỗ, theo GIỜ MÁY CHỦ: lệch giữa serverNow và đồng hồ trình duyệt được tính một lần
 * khi nhận dữ liệu → máy khách chỉnh giờ sai vài phút cũng không đổi số giây còn lại.
 * Chưa có đơn (expiresAt rỗng) → đứng yên, done = false (trang không bị đẩy về chọn vé khi đang tải).
 */
export function useHoldCountdown(expiresAt, serverNow) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const offset = useMemo(() => (serverNow ? Date.parse(serverNow) - Date.now() : 0), [serverNow, expiresAt])
  return useCountdown(expiresAt ? Date.parse(expiresAt) - offset : null)
}
