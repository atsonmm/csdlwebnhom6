import { useCallback, useRef, useState } from 'react'
import { ExternalLink, Link2, MessageCircle, Share2, Smartphone } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useToast } from '@/components/common/Toast'
import { useClickOutside, useEscapeKey } from '@/hooks'
import { slugPath } from '@/utils/eventFormat'

const ITEM = 'flex min-h-11 w-full items-center gap-2.5 px-3 text-left text-sm transition-colors hover:bg-line'

/**
 * Nút "Chia sẻ" của trang sự kiện: Facebook, Zalo, sao chép liên kết, bảng chia sẻ của máy (nếu có).
 * Zalo không có địa chỉ chia sẻ công khai cho web nên sao chép sẵn liên kết rồi mở Zalo Web để dán.
 */
export default function ShareMenu({ event, disabled = false }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(ref, close, open)
  useEscapeKey(close, open)
  const url = `${window.location.origin}${slugPath(event.slug)}` // bỏ phần ?…#… của địa chỉ đang mở

  const copy = async (done) => {
    close()
    try {
      await navigator.clipboard.writeText(url)
      toast(done)
    } catch {
      toast(t('Không sao chép được, hãy copy từ thanh địa chỉ'))
    }
  }
  const native = () => {
    close()
    navigator.share({ title: event.title, url }).catch(() => {}) // người dùng đóng bảng chia sẻ: không phải lỗi
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="press flex h-11 items-center gap-1.5 rounded-sm border border-line bg-surface px-3 text-xs font-bold md:h-9"
      >
        <Share2 className="size-4" aria-hidden /> {t('Chia sẻ')}
      </button>

      {open && (
        <div role="menu" aria-label={t('Chia sẻ')} className="absolute left-0 top-full z-30 mt-2 w-56 animate-pop overflow-hidden rounded-sm border border-line bg-surface">
          <a
            role="menuitem"
            href={`https://www.facebook.com/sharer/sharer.php?${new URLSearchParams({ u: url })}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={close}
            className={ITEM}
          >
            <ExternalLink className="size-4" aria-hidden /> Facebook
          </a>
          <a
            role="menuitem"
            href="https://chat.zalo.me/"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => copy(t('Đã sao chép liên kết, dán vào Zalo để gửi'))}
            className={ITEM}
          >
            <MessageCircle className="size-4" aria-hidden /> Zalo
          </a>
          <button type="button" role="menuitem" onClick={() => copy(t('Đã sao chép liên kết sự kiện'))} className={ITEM}>
            <Link2 className="size-4" aria-hidden /> {t('Sao chép liên kết')}
          </button>
          {typeof navigator.share === 'function' && (
            <button type="button" role="menuitem" onClick={native} className={ITEM}>
              <Smartphone className="size-4" aria-hidden /> {t('Ứng dụng khác…')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
