import { Camera } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/utils'

const RATIOS = {
  '16:9': 'aspect-video',
  '16:10': 'aspect-[16/10]',
  '4:3': 'aspect-[4/3]',
  '3:2': 'aspect-[3/2]',
  '3:4': 'aspect-[3/4]',
  '4:5': 'aspect-[4/5]',
  '1:1': 'aspect-square',
}

/**
 * Ảnh giữ chỗ đúng tỉ lệ thiết kế, có nhãn "ẢNH SỰ KIỆN · 3:2" góc phải.
 * - tone: 'light' (sọc be) | 'dark' (sọc nâu đen)
 * - ratio: một key trong RATIOS, hoặc null để lấp đầy khung cha (absolute inset-0)
 * - src: khi có ảnh thật, render <img> thay cho sọc
 * - eager: tải ngay (banner đầu trang), không đợi tới lúc cuộn / trượt tới
 * - children: nội dung phủ lên ảnh (tem, tiêu đề…)
 */
export default function ImagePlaceholder({
  ratio = '16:9',
  label = 'ẢNH',
  tone = 'light',
  src,
  alt = '',
  showLabel = true,
  eager = false,
  className,
  children,
}) {
  const { t } = useTranslation()
  return (
    <div
      className={cn(
        'overflow-hidden',
        // ratio=null: lấp đầy khung cha — chỉ 'absolute' (để lẫn 'relative' thì Tailwind ưu tiên relative → cao 0, mất ảnh)
        ratio ? `relative ${RATIOS[ratio]}` : 'absolute inset-0',
        tone === 'dark' ? 'stripes-dark text-bg/60' : 'stripes-light text-ink/55',
        className,
      )}
    >
      {src && (
        <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} className="absolute inset-0 size-full object-cover object-[center_20%]" />
      )}
      {showLabel && !src && (
        <span className="pointer-events-none absolute right-3 top-2.5 flex items-center gap-1.5 text-[11px] uppercase tracking-[0.1em] sm:text-[10px]">
          <Camera className="size-3.5" strokeWidth={1.75} aria-hidden />
          {t(label)}
          {ratio && ` · ${ratio}`}
        </span>
      )}
      {children}
    </div>
  )
}
