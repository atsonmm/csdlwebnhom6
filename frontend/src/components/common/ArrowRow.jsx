import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/utils'
import IconButton from './IconButton'

/**
 * Hàng cuộn ngang ở mọi cỡ màn hình. Từ md có mũi tên hai bên, hết đường về phía nào thì mũi tên phía đó ẩn;
 * điện thoại vuốt tay. children: các thẻ, mỗi thẻ tự có bề rộng.
 */
export default function ArrowRow({ className, children }) {
  const { t } = useTranslation()
  const ref = useRef(null)
  const [can, setCan] = useState({ left: false, right: false })

  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    const left = el.scrollLeft > 1
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setCan((c) => (c.left === left && c.right === right ? c : { left, right }))
  }, [])

  useEffect(measure) // số thẻ đổi thì đo lại
  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])

  const move = (dir) => ref.current.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' })
  const arrow = 'absolute top-1/3 z-10 hidden -translate-y-1/2 shadow-md md:grid'

  return (
    <div className="relative">
      <div
        ref={ref}
        onScroll={measure}
        className={cn('-mx-4 flex snap-x scroll-px-4 gap-5 overflow-x-auto px-4 pb-3 pt-1 no-scrollbar sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:scroll-px-0 lg:px-0', className)}
      >
        {children}
      </div>
      {can.left && (
        <IconButton label={t('Sự kiện trước')} onClick={() => move(-1)} className={cn(arrow, 'left-1 lg:-left-4')}>
          <ChevronLeft className="size-5" />
        </IconButton>
      )}
      {can.right && (
        <IconButton label={t('Sự kiện tiếp theo')} onClick={() => move(1)} className={cn(arrow, 'right-1 lg:-right-4')}>
          <ChevronRight className="size-5" />
        </IconButton>
      )}
    </div>
  )
}
