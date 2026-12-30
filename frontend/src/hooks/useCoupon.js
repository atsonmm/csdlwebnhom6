import { useEffect, useState } from 'react'
import { useToast } from '@/components/common/Toast'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import { tx } from '@/i18n'

/**
 * Mã giảm giá ở bước Thanh toán: kiểm tra qua GET /coupons/{code}; máy chủ áp lại khi xác nhận đơn.
 * saved: mã đã chốt vào đơn (quay lại từ trang QR) → áp lại sẵn, không báo gì.
 * Trả { input, setInput, coupon, error, apply, discount } — discount = 0 nếu đơn chưa đủ mức tối thiểu của mã.
 */
export function useCoupon(subtotal, saved = null) {
  const toast = useToast()
  const [input, setRaw] = useState('')
  const [coupon, setCoupon] = useState(null) // { code, amount, minOrder }
  const [error, setError] = useState('')

  useEffect(() => {
    if (!saved) return undefined
    let alive = true
    api(`/coupons/${encodeURIComponent(saved)}`).then((c) => {
      if (!alive) return
      setRaw(c.code)
      setCoupon(c)
    }, () => {}) // mã vừa hết hạn: để trống, khách nhập mã khác
    return () => {
      alive = false
    }
  }, [saved])

  const setInput = (v) => {
    setRaw(v)
    setError('')
  }

  const apply = async () => {
    const code = input.trim().toUpperCase()
    if (!code) return setError(tx('Vui lòng nhập mã giảm giá'))
    let c
    try {
      c = await api(`/coupons/${encodeURIComponent(code)}`)
    } catch (err) {
      setCoupon(null)
      return setError(err.message)
    }
    if (subtotal < c.minOrder) {
      setCoupon(null)
      return setError(tx('Mã {{code}} áp dụng cho đơn từ {{min}}', { code: c.code, min: formatVND(c.minOrder) }))
    }
    setCoupon(c)
    setError('')
    return toast(tx('Đã áp dụng mã {{code}}: giảm {{amount}}', { code: c.code, amount: formatVND(c.amount) }))
  }

  const discount = coupon && subtotal >= coupon.minOrder ? coupon.amount : 0
  return { input, setInput, coupon, error, apply, discount }
}
