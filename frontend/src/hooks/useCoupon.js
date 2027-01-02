import { useEffect, useState } from 'react'
import { useToast } from '@/components/common/Toast'
import { api } from '@/services/api'
import { formatVND } from '@/utils/format'
import { tx } from '@/i18n'

/**
 * Mã giảm giá ở bước Thanh toán: kiểm tra qua GET /coupons/{code}; máy chủ áp lại khi xác nhận đơn.
 * saved: mã đã chốt vào đơn (quay lại từ trang QR) → áp lại sẵn, không báo gì.
 * list: mã đang bật (GET /coupons), mã lợi nhất cho đơn này lên đầu; không tải được thì để trống, khách vẫn gõ mã được.
 * Trả { input, setInput, coupon, error, apply, pick, remove, list, discount } — discount = 0 nếu đơn chưa đủ mức tối thiểu của mã.
 */
/** Mã dùng được trước (giảm nhiều nhất lên đầu), rồi tới mã còn thiếu ít tiền nhất, mã đã dùng nằm cuối */
const sortFor = (list, subtotal) => {
  const ok = (c) => subtotal >= c.minOrder
  return [...list].sort((a, b) => Boolean(a.used) - Boolean(b.used) || ok(b) - ok(a) || (ok(a) ? b.amount - a.amount : a.minOrder - b.minOrder))
}

export function useCoupon(subtotal, saved = null) {
  const toast = useToast()
  const [input, setRaw] = useState('')
  const [coupon, setCoupon] = useState(null) // { code, amount, minOrder }
  const [error, setError] = useState('')

  const [all, setAll] = useState([])

  useEffect(() => {
    let alive = true
    api('/coupons').then((d) => alive && setAll(d.coupons), () => {})
    return () => {
      alive = false
    }
  }, [])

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

  const check = async (raw) => {
    const code = raw.trim().toUpperCase()
    if (!code) return setError(tx('Vui lòng nhập mã giảm giá'))
    let c
    try {
      c = await api(`/coupons/${encodeURIComponent(code)}`)
    } catch (err) {
      setCoupon(null)
      return setError(err.message)
    }
    if (c.used) {
      setCoupon(null)
      return setError(tx('Bạn đã dùng mã {{code}}. Mỗi tài khoản chỉ dùng được một lần.', { code: c.code }))
    }
    if (subtotal < c.minOrder) {
      setCoupon(null)
      return setError(tx('Mã {{code}} áp dụng cho đơn từ {{min}}', { code: c.code, min: formatVND(c.minOrder) }))
    }
    setCoupon(c)
    setError('')
    return toast(tx('Đã áp dụng mã {{code}}: giảm {{amount}}', { code: c.code, amount: formatVND(c.amount) }))
  }

  const remove = () => {
    setInput('')
    setCoupon(null)
  }
  // Xoá trống ô rồi bấm Áp dụng khi đang có mã = bỏ mã
  const apply = () => (coupon && !input.trim() ? remove() : check(input))
  const pick = (code) => {
    setInput(code)
    return check(code)
  }

  const discount = coupon && subtotal >= coupon.minOrder ? coupon.amount : 0
  return { input, setInput, coupon, error, apply, pick, remove, list: sortFor(all, subtotal), discount }
}
