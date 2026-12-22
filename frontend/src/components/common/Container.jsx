import { cn } from '@/utils/utils'

/** Khung nội dung chuẩn: tối đa 1200px, gutter 16 / 24 / 32px */
export default function Container({ as: Tag = 'div', className, children, ...props }) {
  return (
    <Tag className={cn('mx-auto w-full max-w-site px-4 sm:px-6 lg:px-8', className)} {...props}>
      {children}
    </Tag>
  )
}
