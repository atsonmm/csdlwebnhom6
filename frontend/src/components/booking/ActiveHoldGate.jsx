import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { useHoldCountdown } from '@/hooks/useHoldCountdown'
import { cancelHold, getActiveHold } from '@/services/checkout'

const pad = (n) => String(n).padStart(2, '0')

/**
 * Người dùng đang có đơn giữ chỗ chưa thanh toán ở sự kiện này (vd. vừa bấm logo / menu để ra ngoài) mà mở lại trang chọn vé:
 * hiện thanh đỏ đếm lùi "Hoàn tất đặt vé trong" + hộp thoại bắt buộc chọn — "Quay lại đơn cũ" (về bước Bảng câu hỏi) hoặc
 * "Hủy đơn, Mua vé mới" (nhả đơn rồi gọi onReleased để trang tải lại tồn kho / ghế). Không có nút đóng và không đóng bằng Esc.
 */
export default function ActiveHoldGate({ slug, enabled, onReleased }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const [hold, setHold] = useState(null)
  const [busy, setBusy] = useState(false)
  const left = useHoldCountdown(hold?.expiresAt, hold?.serverNow)

  useEffect(() => {
    if (!enabled) return undefined
    let alive = true
    getActiveHold(slug)
      .then((h) => alive && setHold(h))
      .catch(() => {}) // không kiểm tra được: cứ cho chọn vé bình thường
    return () => {
      alive = false
    }
  }, [slug, enabled])

  // Hết giờ khi hộp thoại đang mở: đơn đã bị nhả → đóng, tải lại tồn kho, báo người dùng
  useEffect(() => {
    if (!hold || !left.done) return
    setHold(null)
    onReleased?.()
    toast(t('Hết thời gian giữ vé, vui lòng chọn lại'))
  }, [hold, left.done]) // eslint-disable-line react-hooks/exhaustive-deps

  // Thanh đỏ ghim sát mép trên (nổi trên khung chọn ghế toàn màn hình); báo chiều cao qua biến CSS --hold-bar để khung đó chừa chỗ
  const shown = !!hold
  useEffect(() => {
    if (!shown) return undefined
    document.documentElement.style.setProperty('--hold-bar', '2.25rem')
    return () => document.documentElement.style.removeProperty('--hold-bar')
  }, [shown])

  if (!hold) return null
  const time = `${pad(left.minutes)}:${pad(left.seconds)}`

  const discard = async () => {
    setBusy(true)
    try {
      await cancelHold(hold.id)
    } catch {
      /* đơn đã hết hạn / đã nhả: coi như xong */
    }
    setBusy(false)
    setHold(null)
    onReleased?.()
  }

  return (
    <>
      {/* Thanh đếm ngược: nền là ảnh BANNER của sự kiện (làm mờ) phủ lớp đỏ sẫm; chưa có ảnh thì chỉ còn nền đỏ */}
      <div className="fixed inset-x-0 top-0 z-[60] h-9 overflow-hidden bg-danger text-center text-sm font-medium leading-9 text-white">
        {hold.banner && <img src={hold.banner} alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover blur-sm" />}
        <div aria-hidden className="absolute inset-0 bg-danger/70" />
        <p className="relative truncate px-2">
          {t('Hoàn tất đặt vé trong')} <b role="timer" aria-label={t('Thời gian còn lại')} className="ml-1 tabular-nums">{pad(left.minutes)} : {pad(left.seconds)}</b>
        </p>
      </div>
      <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/60 p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="active-hold-title" className="w-full max-w-sm rounded-sm border border-line bg-surface p-6 text-center">
          <h2 id="active-hold-title" className="font-display text-xl font-medium">{t('Đơn hàng chưa hoàn thành')}</h2>
          <p className="mt-3 text-sm">{t('Bạn đang có đơn hàng chưa hoàn tất.')}<br />{t('Bạn có muốn tiếp tục?')}</p>
          <ul className="mt-3 space-y-1 text-sm">
            {(hold.items || []).map((it) => <li key={it.tierId}>{it.qty} x {it.name}</li>)}
            {(hold.seats || []).length > 0 && <li>{t('Ghế:')} {hold.seats.map((s) => s.label).join(', ')}</li>}
          </ul>
          <Button variant="accent" size="lg" className="mt-5 w-full" disabled={busy} onClick={() => navigate(`/dat-ve/${hold.id}/cau-hoi`)}>
            {t('Quay lại đơn cũ')} ({time})
          </Button>
          <button type="button" disabled={busy} onClick={discard} className="mt-4 text-sm font-bold text-accent disabled:opacity-50">
            {t('Hủy đơn, Mua vé mới')}
          </button>
        </div>
      </div>
    </>
  )
}
