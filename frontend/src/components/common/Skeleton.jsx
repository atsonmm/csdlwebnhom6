import { cn } from '@/utils/utils'

/** Một ô xám nhấp nháy nhẹ thay cho chữ / ảnh đang tải; máy bật giảm chuyển động thì đứng yên.
 *  image: ô ảnh, không bo góc. dark: đặt trên nền tối. (cn không gộp class trùng loại nên hai kiểu này là prop) */
export function Bone({ image = false, dark = false, className }) {
  return <span aria-hidden className={cn('block motion-safe:animate-pulse', !image && 'rounded-sm', dark ? 'bg-white/10' : 'bg-line', className)} />
}

/** Khung chờ cùng hình dáng với từng loại thẻ, để khi dữ liệu về trang không nhảy */
const SHAPES = {
  // TicketCard
  ticket: (
    <div className="flex h-full flex-col border border-line bg-surface">
      <Bone image className="aspect-[16/10]" />
      <div className="flex-1 px-4 pb-3 pt-3.5">
        <Bone className="h-5 w-4/5" />
        <Bone className="mt-2 h-3 w-1/2" />
      </div>
      <div className="flex items-center justify-between border-t border-line px-4 py-3">
        <Bone className="h-4 w-20" />
        <Bone className="h-9 w-16" />
      </div>
    </div>
  ),
  // EventCard
  poster: (
    <div>
      <Bone image className="aspect-[3/4]" />
      <Bone className="mt-3.5 h-4 w-1/2" />
      <Bone className="mt-2 h-5 w-4/5" />
      <Bone className="mt-2 h-4 w-3/5" />
    </div>
  ),
  // TrendingCard
  trending: (
    <div>
      <Bone image className="aspect-video" />
      <Bone className="mt-3 h-4 w-1/2" />
      <Bone className="mt-2 h-5 w-4/5" />
    </div>
  ),
  // SquareEventCard
  square: (
    <div>
      <Bone image className="aspect-square" />
      <Bone className="mt-3 h-5 w-4/5" />
      <Bone className="mt-4 h-4 w-3/5" />
    </div>
  ),
}

/** Mảng `count` khung chờ, đặt thẳng vào hàng cuộn / lưới ở chỗ của các thẻ thật. Trình đọc màn hình bỏ qua */
export const skeletonCards = (shape, count = 4) =>
  Array.from({ length: count }, (_, i) => (
    <div key={`cho-${i}`} aria-hidden data-skeleton={shape} className="h-full">
      {SHAPES[shape]}
    </div>
  ))
