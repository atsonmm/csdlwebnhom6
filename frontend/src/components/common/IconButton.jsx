import { cn } from '@/utils/utils'

/** Nút vuông chỉ có icon — bắt buộc truyền `label` cho screen reader */
export default function IconButton({ label, className, children, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'press grid size-11 shrink-0 md:size-10 place-items-center rounded-sm border border-line bg-surface text-ink',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
