import { cn } from '@/utils/utils'

const variants = {
  /** Đen — hành động phụ ("Đăng ký", "Xem chi tiết") */
  dark: 'bg-ink text-bg hover:bg-ink-2',
  /** Xanh rêu — hành động chính ("Mua vé", "Tiếp tục", "Thanh toán") */
  accent: 'bg-accent text-white hover:bg-accent-hover',
  /** Nền giấy, viền mảnh */
  light: 'border border-line bg-surface text-ink hover:border-ink',
  /** Chỉ viền đen, không nền */
  outline: 'border border-ink bg-transparent text-ink hover:bg-ink hover:text-bg',
  /** Đỏ — hành động huỷ / từ chối / xoá */
  danger: 'bg-danger text-white hover:brightness-110',
  /** Viền đỏ, nền giấy — huỷ phụ */
  dangerLight: 'border border-danger bg-surface text-danger hover:bg-danger hover:text-white',
  /** Nút đen nhỏ — "Đặt" trong lịch diễn */
  solid: 'bg-ink text-bg hover:bg-accent',
}

const sizes = {
  xs: 'h-11 px-3 text-xs rounded-sm md:h-7 md:px-2.5',
  sm: 'h-11 px-3.5 text-xs rounded-sm md:h-8 md:px-3',
  md: 'h-11 px-5 text-sm rounded-sm md:h-[42px]',
  lg: 'h-[52px] px-7 text-base rounded-sm',
}

/**
 * Nút đa năng. Dùng `as="a"` để render thẻ <a>.
 * <Button variant="accent" size="sm">Lấy vé</Button>
 */
export default function Button({
  as: Tag = 'button',
  variant = 'dark',
  size = 'md',
  className,
  children,
  ...props
}) {
  const typeProp = Tag === 'button' && !props.type ? { type: 'button' } : {}
  return (
    <Tag
      className={cn(
        'press inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-semibold',
        'disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
      )}
      {...typeProp}
      {...props}
    >
      {children}
    </Tag>
  )
}