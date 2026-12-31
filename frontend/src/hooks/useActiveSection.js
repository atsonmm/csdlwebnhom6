import { useEffect, useState } from 'react'

const SLACK = 8 // px dư cho sai số làm tròn khi cuộn

/** Khoảng cách từ mép trên màn hình tới chỗ khu dừng khi bấm mục: lấy đúng số trình duyệt dùng (scroll-padding của trang + scroll-margin của khu) */
const stopAt = (el) =>
  (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + (parseFloat(getComputedStyle(el).scrollMarginTop) || 0)

/** id của khu đang xem: khu cuối cùng đã tới chỗ dừng; cuộn hết trang → khu cuối. Chưa tới khu nào → null */
export function useActiveSection(ids) {
  const [active, setActive] = useState(null)
  const key = ids.join(' ')

  useEffect(() => {
    const list = key.split(' ')
    const update = () => {
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      const reached = list.filter((id) => {
        const el = document.getElementById(id)
        return el && el.getBoundingClientRect().top <= stopAt(el) + SLACK
      })
      setActive((atEnd ? list : reached).at(-1) ?? null)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [key])

  return active
}
