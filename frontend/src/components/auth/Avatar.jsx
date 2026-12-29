import { cn } from '@/utils/utils'

const initials = (name = '') => {
  const w = name.trim().split(/\s+/)
  return ((w[0]?.[0] || '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase()
}

/** Ảnh đại diện; chưa có ảnh thì hiện chữ cái đầu của tên. className: kích thước + cỡ chữ */
export default function Avatar({ user, className }) {
  return (
    <span className={cn('grid shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-accent font-semibold text-white', className)}>
      {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="size-full object-cover" /> : initials(user.name)}
    </span>
  )
}
