import { Link } from 'react-router-dom'
import { Bell, BellRing, CalendarDays, ChevronRight, Heart, MapPin, Navigation, Repeat, Share2 } from 'lucide-react'
import { useCountdown } from '@/hooks/useCountdown'
import { formatEventDate, formatShortDate, isOver, slugPath } from '@/utils/eventFormat'
import { formatVND } from '@/utils/format'
import { directionsUrl, mapQuery } from '@/utils/maps'
import { cn } from '@/utils/utils'
import Button from '@/components/common/Button'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import EventBadge from '@/components/cards/EventBadge'
import { useToast } from '@/components/common/Toast'
import { useMark } from '@/hooks/useMark'
import { useTranslation } from 'react-i18next'

function TimeBox({ value, label }) {
  return (
    <div className="flex min-w-14 flex-col items-center rounded-sm border border-line bg-bg px-2 py-1.5">
      <span className="font-display text-2xl font-medium leading-none tabular-nums">{String(value).padStart(2, '0')}</span>
      <span className="mt-1 tabular-nums text-[11px] font-semibold uppercase text-muted">{label}</span>
    </div>
  )
}

/** Mọi suất diễn đều đã KẾT THÚC → sự kiện đã diễn ra (khác "hết vé", khác "đang diễn") */
export const isEventEnded = (event) => event.shows?.length > 0 && event.shows.every((s) => isOver(s))
/** Mọi suất đều đã bắt đầu: ngừng bán vé, dù có thể vẫn đang diễn */
export const allStarted = (event) =>
  event.shows?.length > 0 && event.shows.every((s) => s.closed ?? s.start.getTime() < Date.now())

/** Khối đầu trang sự kiện: thông tin + giá + CTA | banner, ngăn bởi đường xé vé.
 *  preview: bản xem trước cho Quản trị — mọi nút chỉ để nhìn, không bấm được */
export default function EventHero({ event, onBuy, onShowTickets, saleClosed = false, preview = false }) {
  const { t: tr } = useTranslation()
  const toast = useToast()
  const place = mapQuery(event)
  const markId = preview ? null : event.slug
  const [saved, toggleSaved] = useMark('events', markId, { added: tr('Đã lưu sự kiện ♥'), removed: tr('Đã bỏ lưu sự kiện') })
  const [remind, toggleRemind] = useMark('reminders', markId, { added: tr('Bạn sẽ nhận email khi sự kiện mở bán'), removed: tr('Đã tắt nhắc nhở') })
  const cd = useCountdown(event.status === 'coming' ? event.saleOpensAt.getTime() : null)
  const onSale = event.status !== 'coming' || cd.done
  const ended = isEventEnded(event)
  const soldOut = event.soldOut ?? event.tiers.every((t) => t.remaining === 0)
  // Tính lại tại chỗ vì đồng hồ mở bán / đóng bán chạy ngay trên trang; "sắp hết", "mới mở" lấy từ máy chủ
  const badge = ended ? 'ended' : allStarted(event) ? 'closed' : !onSale ? 'coming' : soldOut ? 'sold-out' : saleClosed ? 'closed'
    : ['low', 'new'].includes(event.saleState) ? event.saleState : 'on-sale'

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast(tr('Đã sao chép liên kết sự kiện'))
    } catch {
      toast(tr('Không sao chép được, hãy copy từ thanh địa chỉ'))
    }
  }

  return (
    <div className="grid rounded-sm border border-line bg-surface lg:grid-cols-[minmax(340px,0.85fr)_1.6fr]">
      {/* Banner */}
      <div className="relative order-1 border-b border-line lg:order-2 lg:border-b-0 lg:border-l">
        <div className="h-full overflow-hidden">
          {event.bannerUrl ? (
            <img src={event.bannerUrl} alt={`Banner ${event.title}`} className="aspect-video h-full w-full object-cover lg:aspect-auto lg:min-h-[440px]" />
          ) : (
          <ImagePlaceholder ratio="16:9" tone="dark" label={tr('ẢNH BANNER')} className="lg:aspect-auto lg:h-full lg:min-h-[440px]">
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-bg">
              <p className="text-[11px] font-semibold tracking-[0.1em] text-bg/80">{event.categoryLabel.toUpperCase()}</p>
              <p className="mt-2 max-w-md font-display text-3xl font-medium leading-tight tracking-tight sm:text-4xl">{event.title}</p>
              <p className="mt-3 font-display text-2xl font-medium text-bg sm:text-3xl">{formatShortDate(event.start)}</p>
              <p className="mt-1 text-xs uppercase tracking-wider text-bg/80 sm:text-sm">{event.venue}</p>
            </div>
          </ImagePlaceholder>
          )}
        </div>
      </div>

      {/* Thông tin */}
      <div className="order-2 flex flex-col p-5 sm:p-7 lg:order-1">
        <div className="flex flex-wrap items-center gap-2">
          <EventBadge state={badge} size="sm" />
          <span className="flex items-center gap-1.5 rounded-sm border border-line bg-bg px-2 py-0.5 text-xs font-semibold">
            {event.categoryLabel}
          </span>
        </div>

        <h1 className="mt-3 font-display text-3xl font-medium leading-[1.05] tracking-tight sm:text-4xl">{event.title}</h1>

        <p className="mt-4 flex items-start gap-2.5 text-sm font-semibold text-ok">
          <CalendarDays className="mt-0.5 size-4 shrink-0" />
          {event.startTime} – {event.endTime}, {formatEventDate(event.start)}
        </p>
        <div className="mt-2.5 flex items-start gap-2.5 text-sm">
          <MapPin className="mt-0.5 size-4 shrink-0 text-ok" />
          <div>
            {event.isOnline && <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">{tr('Sự kiện Online')}</p>}
            <p className="font-semibold text-ok">{event.venue}</p>
            <p className="text-muted">{event.address}</p>
            {place && (
              <a
                href={directionsUrl(place)}
                target="_blank"
                rel="noopener noreferrer"
                className={cn('inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-ok underline-offset-4 hover:underline md:min-h-8', preview && 'pointer-events-none')}
                tabIndex={preview ? -1 : undefined}
              >
                <Navigation className="size-3.5" aria-hidden /> {tr('Chỉ đường')}
              </a>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center gap-2 lg:mt-auto lg:pt-8">
          <button type="button" disabled={preview} onClick={toggleSaved} aria-pressed={saved} className="press flex h-11 items-center gap-1.5 md:h-9 rounded-sm border border-line bg-surface px-3 text-xs font-bold">
            <Heart className={cn('size-4', saved && 'fill-accent text-accent')} /> {saved ? tr('Đã lưu') : tr('Lưu')}
          </button>
          <button type="button" disabled={preview} onClick={share} className="press flex h-11 items-center gap-1.5 md:h-9 rounded-sm border border-line bg-surface px-3 text-xs font-bold">
            <Share2 className="size-4" /> {tr('Chia sẻ')}
          </button>
          {event.resaleCount > 0 && (
            <Link
              to={`${slugPath(event.slug)}/ban-lai`}
              className={cn('ml-auto flex min-h-11 items-center gap-1 text-xs font-semibold text-ok underline-offset-4 hover:underline', preview && 'pointer-events-none')}
              tabIndex={preview ? -1 : undefined}
            >
              <Repeat className="size-3.5" /> {event.resaleCount} {tr('vé bán lại')}
            </Link>
          )}
        </div>

        <div className="mt-4 border-t border-line pt-4">
          <button type="button" disabled={preview} onClick={onShowTickets} className="group flex min-h-11 items-center gap-2 text-left">
            <span className="text-sm font-bold">{tr('Giá từ')}</span>
            <span className="font-display text-3xl font-medium text-ok">{formatVND(event.minPrice)}</span>
            <ChevronRight className="size-5 text-ok transition-transform group-hover:translate-x-1" />
          </button>

          {ended ? (
            <Button variant="light" size="lg" className={cn('mt-4 w-full', !preview && 'max-lg:hidden')} disabled>
              {tr('Sự kiện đã diễn ra')}
            </Button>
          ) : onSale ? (
            <Button variant="accent" size="lg" className={cn('mt-4 w-full', !preview && 'max-lg:hidden')} onClick={onBuy} disabled={preview || soldOut || saleClosed}>
              {saleClosed ? tr('Đã đóng bán vé') : soldOut ? tr('Đã bán hết vé') : tr('Mua vé ngay')}
            </Button>
          ) : (
            <div className="mt-4">
              <p className="mb-2 text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{tr('MỞ BÁN SAU')}</p>
              <div className="flex gap-2">
                <TimeBox value={cd.days} label={tr('Ngày')} />
                <TimeBox value={cd.hours} label={tr('Giờ')} />
                <TimeBox value={cd.minutes} label={tr('Phút')} />
                <TimeBox value={cd.seconds} label={tr('Giây')} />
              </div>
              <Button
                variant={remind ? 'light' : 'dark'}
                size="lg"
                className="mt-4 w-full"
                disabled={preview}
                aria-pressed={remind}
                onClick={toggleRemind}
              >
                {remind ? <BellRing className="size-5" /> : <Bell className="size-5" />}
                {remind ? tr('Đã bật nhắc mở bán') : tr('Nhắc tôi khi mở bán')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
