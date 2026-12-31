import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useActiveSection } from '@/hooks/useActiveSection'
import { cn } from '@/utils/utils'

const SUB_NAV = [
  { id: 'gioi-thieu', label: 'Giới thiệu' },
  { id: 'dia-diem', label: 'Địa điểm' },
  { id: 've', label: 'Lịch diễn & giá vé' },
  { id: 'dieu-khoan', label: 'Điều khoản' },
  { id: 'ban-to-chuc', label: 'Ban tổ chức' },
]

export const scrollToId = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

/** Thanh mục con của trang sự kiện, đánh dấu khu đang xem. missing: { id: true } = khu không có trên trang */
export default function EventSubNav({ missing }) {
  const { t } = useTranslation()
  const items = SUB_NAV.filter((s) => !missing[s.id])
  const active = useActiveSection(items.map((s) => s.id))
  const bar = useRef(null)

  // Màn hẹp: trượt ngang để mục đang xem nằm giữa thanh (chỉ cuộn thanh, không đụng vị trí trang)
  useEffect(() => {
    const el = bar.current?.querySelector('[aria-current]')
    if (el) bar.current.scrollTo?.({ left: el.offsetLeft - (bar.current.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' })
  }, [active])

  return (
    <div
      ref={bar}
      className="sticky top-[112px] z-20 -mx-4 mt-8 flex gap-6 overflow-x-auto border-b border-line bg-bg/95 px-4 no-scrollbar backdrop-blur sm:-mx-6 sm:px-6 md:top-[126px] lg:mx-0 lg:px-0"
    >
      {items.map((s) => (
        <button
          key={s.id}
          type="button"
          aria-current={active === s.id ? 'location' : undefined}
          onClick={() => scrollToId(s.id)}
          className={cn(
            '-mb-px shrink-0 border-b-2 px-1 py-3 text-sm font-medium transition-colors',
            active === s.id ? 'border-accent text-ink' : 'border-transparent text-muted hover:border-ink hover:text-ink',
          )}
        >
          {t(s.label)}
        </button>
      ))}
    </div>
  )
}
