import { Children } from 'react'
import { cn } from '@/utils/utils'

const COLS = {
  3: 'lg:grid-cols-3',
  4: 'lg:grid-cols-4',
}

/**
 * Hàng thẻ responsive:
 *  - < lg: vuốt ngang có snap, thẻ sau "ló" ra để gợi ý cuộn
 *  - ≥ lg: grid đều cột
 * bleed: cho hàng cuộn tràn ra mép màn hình (bù gutter của Container)
 */
export default function ScrollRow({ cols = 4, bleed = true, className, itemClassName, children }) {
  return (
    <div
      className={cn(
        'flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 pt-1 no-scrollbar',
        bleed && '-mx-4 scroll-px-4 px-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:px-0',
        'lg:grid lg:gap-5 lg:overflow-visible lg:pb-0',
        COLS[cols],
        className,
      )}
    >
      {Children.map(children, (child) => (
        <div className={cn('shrink-0 snap-start lg:w-auto', itemClassName || 'w-[78%] sm:w-[46%] md:w-[38%]')}>
          {child}
        </div>
      ))}
    </div>
  )
}
