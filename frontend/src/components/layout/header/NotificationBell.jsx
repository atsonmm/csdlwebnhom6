import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import IconButton from '@/components/common/IconButton'
import { useAuth } from '@/context/AuthProvider'
import { useClickOutside, useEscapeKey } from '@/hooks'
import { api } from '@/services/api'
import { cn } from '@/utils/utils'

const EVERY = 60_000
const EMPTY = { items: [], unread: 0 }

/** Chuông thông báo ở đầu trang. Chưa đăng nhập thì không hiện. Đổi tài khoản là bắt đầu lại từ đầu (key) */
export default function NotificationBell() {
  const { user } = useAuth()
  return user ? <UserBell key={user.id} /> : null
}

function UserBell() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [data, setData] = useState(EMPTY)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const latest = useRef(0) // chỉ nhận kết quả của lần tải mới nhất
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(box, close, open)
  useEscapeKey(close, open)

  const load = useCallback(() => {
    const turn = ++latest.current
    return api('/notifications')
      .then((d) => {
        if (turn !== latest.current) return
        setData(d)
        setFailed(false)
      })
      .catch(() => turn === latest.current && setFailed(true)) // lỗi mạng: giữ danh sách đang có
  }, [])

  useEffect(() => {
    load()
  }, [load, pathname])
  useEffect(() => {
    const check = () => document.visibilityState !== 'hidden' && load() // tab đang ẩn thì thôi, quay lại mới hỏi
    const timer = setInterval(check, EVERY)
    window.addEventListener('focus', check)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', check)
    }
  }, [load])

  // Đổi trên màn hình ngay, máy chủ trả lời sau; lỗi thì tải lại cho đúng
  const markRead = (body, match) => {
    latest.current++ // bỏ kết quả tải còn đang chờ, kẻo nó làm thông báo thành chưa đọc trở lại
    setData((d) => {
      const items = d.items.map((n) => (match(n) ? { ...n, read: true } : n))
      const changed = d.items.filter((n) => !n.read && match(n)).length
      return { items, unread: body.upTo ? 0 : Math.max(0, d.unread - changed) }
    })
    api('/notifications/read', { method: 'POST', body }).then(({ unread }) => setData((d) => ({ ...d, unread }))).catch(load)
  }
  const pick = (n) => {
    setOpen(false)
    if (!n.read) markRead({ id: n.id }, (x) => x.id === n.id)
    navigate(n.link)
  }

  const { items, unread } = data
  const label = unread > 0 ? t('Thông báo, {{n}} chưa đọc', { n: unread }) : t('Thông báo')
  return (
    <div ref={box} className="sm:relative">
      <IconButton label={label} aria-expanded={open} onClick={() => { setOpen((o) => !o); if (!open) load() }} className="relative">
        <Bell className="size-5" strokeWidth={2.25} />
        {unread > 0 && (
          <span aria-hidden className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold tabular-nums text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </IconButton>

      {open && (
        <section aria-label={t('Thông báo')} className="absolute inset-x-4 top-16 z-50 flex max-h-[70vh] animate-pop flex-col rounded-sm border border-line bg-surface sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96">
          <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-4">
            <h2 className="font-bold">{t('Thông báo')}</h2>
            {unread > 0 && items.length > 0 && (
              <button type="button" onClick={() => markRead({ upTo: items[0].id }, () => true)} className="min-h-11 text-sm font-semibold text-accent hover:underline">
                {t('Đánh dấu đã đọc tất cả')}
              </button>
            )}
          </div>
          {items.length > 0 ? (
            <ul className="divide-y divide-line overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => pick(n)} className={cn('flex w-full gap-3 px-4 py-3 text-left text-sm hover:bg-line/60', !n.read && 'bg-accent/5')}>
                    <span aria-hidden className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-danger')} />
                    <span className="min-w-0">
                      {!n.read && <span className="sr-only">{t('Chưa đọc')}: </span>}
                      <b className={cn('block', n.read && 'font-semibold')}>{n.title}</b>
                      <span className="mt-0.5 block break-words text-muted">{n.body}</span>
                      <time dateTime={n.createdAt} className="mt-1 block text-xs text-muted">
                        {new Date(n.createdAt).toLocaleString(i18n.language === 'en' ? 'en-GB' : 'vi-VN', { dateStyle: 'short', timeStyle: 'short' })}
                      </time>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-8 text-center text-sm text-muted">{failed ? t('Chưa tải được thông báo, bạn thử lại sau nhé.') : t('Bạn chưa có thông báo nào.')}</p>
          )}
        </section>
      )}
    </div>
  )
}
