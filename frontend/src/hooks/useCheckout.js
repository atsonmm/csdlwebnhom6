import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '@/components/common/Toast'
import { api } from '@/services/api'
import { cancelHold, recallPick } from '@/services/checkout'
import { slugPath } from '@/utils/eventFormat'
import { useCheckoutHold } from './useCheckoutHold'
import { useHoldCountdown } from './useHoldCountdown'
import { LEAVE_BACK, useLeaveGuard } from './useLeaveGuard'
import { tx } from '@/i18n'

/**
 * Mọi thứ một trang đếm giờ (Bảng câu hỏi / Thanh toán) cần: đơn giữ chỗ theo mã đơn, đồng hồ theo giờ máy chủ,
 * chặn rời trang ("Hủy đơn hàng?") và xử lý hết giờ. done = đã thanh toán xong → thôi chặn, thôi canh giờ.
 * backTo: bước liền trước TRONG luồng (Thanh toán → Bảng câu hỏi): nút Quay lại của trình duyệt đi tới đó, không hỏi hủy đơn.
 * Không có lối quay lại bước chọn vé: rời hẳn khỏi luồng = hủy đơn (hộp thoại "Hủy đơn hàng?").
 * Trả { hold, status, error, setHold, reload, left, guard, pickPath }.
 */
export function useCheckout(orderId, { done = false, backTo = null } = {}) {
  const navigate = useNavigate()
  const toast = useToast()
  const { hold, status, error, setHold, reload } = useCheckoutHold(orderId)
  const left = useHoldCountdown(hold?.expiresAt, hold?.serverNow)
  // Trang chọn vé của đơn này: lúc giữ chỗ đã nhớ lại; tải lại trang thì suy ra từ slug + suất của đơn
  const pickPath = recallPick(orderId) || (hold ? (hold.kind === 'resale' ? `${slugPath(hold.slug)}/ban-lai` : `${slugPath(hold.slug)}/dat-ve?suat=${hold.showId}`) : '/')

  const timeUp = status === 'ready' && left.done
  const guard = useLeaveGuard({
    enabled: status === 'ready' && !done && !timeUp,
    onBack: backTo ? () => navigate(backTo) : undefined,
    onConfirm: async (to) => {
      try {
        await cancelHold(orderId)
      } catch {
        /* đơn đã hết hạn / đã nhả: coi như xong */
      }
      // Back → về trang chọn vé bằng THAY thế trang hiện tại: bấm Back ở đó không quay lại trang của đơn đã nhả (vòng toast sai)
      if (to === LEAVE_BACK) navigate(pickPath, { replace: true })
      else navigate(to)
    },
  })

  const [over, setOver] = useState(false)
  useEffect(() => {
    if (done || !(timeUp || status === 'expired')) return undefined
    let alive = true
    ;(async () => {
      // Hết giờ (đồng hồ chạy hết HOẶC 410) có thể là đơn VỪA được thanh toán (tải lại sau khi trả, mạng chậm): xem đơn đã trả
      // chưa trước khi nhả hay báo "hết giờ"
      const paid = await api('/orders').then((d) => d.orders.some((o) => o.id === orderId && o.status === 'paid')).catch(() => false)
      if (!alive) return undefined
      if (paid) return navigate('/ve-cua-toi', { replace: true })
      if (timeUp) await cancelHold(orderId).catch(() => {}) // nhả ngay, không chờ vòng dọn nền của máy chủ
      if (!alive) return undefined
      toast(tx('Hết thời gian giữ vé, vui lòng chọn lại'))
      setOver(true)
      return navigate(pickPath, { replace: true })
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, timeUp, status, orderId])

  return { hold, status: over ? 'expired' : status, error, setHold, reload, left, guard, pickPath }
}
