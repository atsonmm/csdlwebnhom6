import { useState } from 'react'
import { ChevronRight, Headphones, Repeat, TicketPercent } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useCountdown } from '@/hooks/useCountdown'
import { useEvent } from '@/hooks/useEvent'
import { useEventStock } from '@/hooks/useEventStock'
import { eventListPath } from '@/utils/eventFilter'
import { bookingPath, slugPath } from '@/utils/eventFormat'
import { formatVND } from '@/utils/format'
import { mapQuery } from '@/utils/maps'
import { cn } from '@/utils/utils'
import { useAuth } from '@/context/AuthProvider'
import TicketCard from '@/components/cards/TicketCard'
import EventHero, { allStarted, isEventEnded } from '@/components/event/EventHero'
import { EventAbout, EventTerms, OrganizerInfo, TicketInfo } from '@/components/event/EventSections'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import EventLocation from '@/components/event/EventLocation'
import EventSkeleton from '@/components/event/EventSkeleton'
import LoadFailed from '@/components/common/LoadFailed'
import ScrollRow from '@/components/common/ScrollRow'
import Section from '@/components/common/Section'
import { useToast } from '@/components/common/Toast'
import { COMPANY } from '@/constants/policies'
import NotFoundPage from '../NotFound/NotFoundPage'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '@/hooks/usePageTitle'

const SUB_NAV = [
  { id: 'gioi-thieu', label: 'Giới thiệu' },
  { id: 'dia-diem', label: 'Địa điểm' },
  { id: 've', label: 'Lịch diễn & giá vé' },
  { id: 'dieu-khoan', label: 'Điều khoản' },
  { id: 'ban-to-chuc', label: 'Ban tổ chức' },
]

const scrollToId = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

function Sidebar({ event }) {
  const { t: tr } = useTranslation()
  const toast = useToast()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText('NHIP50')
      setCopied(true)
      toast(tr('Đã sao chép mã NHIP50'))
    } catch {
      toast(tr('Không sao chép được, hãy tự nhập mã NHIP50 khi thanh toán'))
    }
  }

  return (
    <aside className="space-y-5 lg:sticky lg:top-40">
      <div className="rounded-sm border border-line bg-accent p-5 text-bg">
        <TicketPercent className="size-7 text-bg" />
        <p className="mt-2 font-display text-2xl font-medium leading-tight">
          {tr('Giảm')} <span className="underline decoration-1 underline-offset-4">50K</span> {tr('khi quét QR')}
        </p>
        <p className="mt-1 text-xs text-bg/80">{tr('Áp dụng cho đơn từ 500K. Nhập mã ở bước thanh toán.')}</p>
        <button
          type="button"
          onClick={copy}
          className="press mt-4 flex min-h-11 w-full items-center justify-between rounded-sm border border-line bg-surface px-3 py-2.5 text-sm font-semibold tracking-[0.1em] text-ink uppercase"
        >
          NHIP50
          <span className="font-sans text-xs tracking-normal text-ok">{copied ? tr('Đã chép ✓') : tr('Sao chép')}</span>
        </button>
      </div>

      {event.resaleCount > 0 && (
        <Link to={`${slugPath(event.slug)}/ban-lai`} className="group block rounded-sm border border-line bg-ok p-5 text-bg transition hover:-translate-y-0.5">
          <Repeat className="size-6 text-bg" />
          <p className="mt-2 font-display text-xl font-medium">{event.resaleCount} {tr('vé đang bán lại')}</p>
          <p className="mt-1 flex items-center gap-1 text-xs text-bg/80">
            {tr('Xem vé bán lại')} <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-1" />
          </p>
        </Link>
      )}

      <div className="rounded-sm border border-line bg-surface p-5">
        <Headphones className="size-6" />
        <p className="mt-2 font-bold">{tr('Cần hỗ trợ?')}</p>
        <p className="mt-1 text-sm text-muted">
          Hotline <b className="text-ink">{COMPANY.hotline}</b> {tr('(8:00–23:00 mỗi ngày)')}
        </p>
      </div>
    </aside>
  )
}

function EventView({ event: baseEvent }) {
  const { t: tr } = useTranslation()
  // Suất còn mở đầu tiên (suất đã bắt đầu thì ngừng bán)
  const openShows = baseEvent.shows.filter((s) => !s.closed)
  const firstOpen = openShows[0] ?? baseEvent.shows[0]
  const { event } = useEventStock(baseEvent, firstOpen.id)
  const navigate = useNavigate()
  const { requireAuth } = useAuth()
  const cd = useCountdown(event.status === 'coming' ? event.saleOpensAt.getTime() : null)
  // Giờ đóng bán do BTC đặt: qua giờ (kể cả khi đang mở trang) → khoá mọi nút mua, khỏi bấm rồi mới nhận lỗi 409
  const saleEnd = useCountdown(event.saleEndsAt ? event.saleEndsAt.getTime() : null)
  const saleClosed = (Boolean(event.saleEndsAt) && saleEnd.done) || allStarted(event)
  const onSale = event.status !== 'coming' || cd.done
  const soldOut = event.soldOut ?? event.tiers.every((t) => t.remaining === 0) // máy chủ xét mọi suất còn mở
  const ended = isEventEnded(event) // mọi suất đã qua: hiện "Đã diễn ra" thay vì "Hết vé"
  const related = event.related
  // Khu nào không có trên trang thì cũng không có mục trên thanh
  const missing = { 'dia-diem': !mapQuery(event), 'dieu-khoan': !event.terms }

  /** Mua vé một suất: đăng nhập → trang chọn vé (đồng ý điều khoản nằm ở bước Thanh toán).
   *  Nút ở đầu trang: 1 suất → mua luôn, nhiều suất → cuộn tới Lịch diễn */
  const buyShow = (showId) => requireAuth(() => navigate(bookingPath(event.slug, showId)))
  const buy = () => (openShows.length > 1 ? scrollToId('ve') : buyShow(firstOpen.id))

  return (
    <div className="pb-24 lg:pb-0">
      <Container className="pt-5 md:pt-8">
        <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-muted">
          <Link to="/" className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap hover:text-ink hover:underline">
            {tr('Trang chủ')}
          </Link>
          <ChevronRight className="size-3.5 shrink-0" />
          <Link to={eventListPath({ category: event.category })} className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap hover:text-ink hover:underline">
            {event.categoryLabel}
          </Link>
          <ChevronRight className="size-3.5 shrink-0" />
          <span className="truncate font-semibold text-ink">{event.title}</span>
        </nav>

        <EventHero event={event} onBuy={buy} onShowTickets={() => scrollToId('ve')} saleClosed={saleClosed} />

        {/* Thanh mục con */}
        <div className="sticky top-[112px] z-20 -mx-4 mt-8 flex gap-6 overflow-x-auto border-b border-line bg-bg/95 px-4 no-scrollbar backdrop-blur sm:-mx-6 sm:px-6 md:top-[126px] lg:mx-0 lg:px-0">
          {SUB_NAV.filter((s) => !missing[s.id]).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => scrollToId(s.id)}
              className="-mb-px shrink-0 border-b-2 border-transparent px-1 py-3 text-sm font-medium text-muted transition-colors hover:border-ink hover:text-ink"
            >
              {tr(s.label)}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start lg:gap-8">
          <div className="min-w-0 space-y-6">
            <EventAbout event={event} />
            <EventLocation event={event} />
            <TicketInfo event={event} onBuy={buyShow} onSale={onSale && !soldOut} saleClosed={saleClosed} />
            <EventTerms terms={event.terms} />
            <OrganizerInfo event={event} />
          </div>
          <Sidebar event={event} />
        </div>
      </Container>

      {related.length > 0 && (
        <Section title={tr('Có thể bạn cũng thích')} className="mt-4">
          <ScrollRow cols={4} className="pb-4">
            {related.map((e) => (
              <TicketCard key={e.slug} event={e} />
            ))}
          </ScrollRow>
        </Section>
      )}

      {/* Thanh mua vé cố định trên mobile */}
      <div data-bottom-bar className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-site items-center gap-3">
          <div className="flex-1">
            <p className="text-xs text-muted">{tr('Giá từ')}</p>
            <p className="font-display text-xl font-medium text-ok">{formatVND(event.minPrice)}</p>
          </div>
          <Button
            variant={onSale ? 'accent' : 'dark'}
            className={cn('min-w-36')}
            disabled={ended || soldOut || saleClosed}
            onClick={onSale ? buy : () => scrollToId('ve')}
          >
            {ended ? tr('Đã diễn ra') : saleClosed ? tr('Đã đóng bán vé') : soldOut ? tr('Hết vé') : onSale ? tr('Mua vé ngay') : tr('Sắp mở bán')}
          </Button>
        </div>
      </div>
    </div>
  )
}

/** Trang chi tiết sự kiện: /su-kien/:slug */
export default function EventPage() {
  const { t: tr } = useTranslation()
  const { slug } = useParams()
  const { event, loading, error, reload } = useEvent(slug)
  usePageTitle(event?.title)
  if (loading) {
    return (
      <Container className="pt-5 md:pt-8">
        <div aria-hidden className="mb-4 h-11" /> {/* chỗ của đường dẫn đầu trang */}
        <EventSkeleton />
      </Container>
    )
  }
  if (error) return <LoadFailed title={tr('Chưa tải được sự kiện')} onRetry={reload} />
  if (!event) return <NotFoundPage />
  return <EventView key={slug} event={event} />
}
