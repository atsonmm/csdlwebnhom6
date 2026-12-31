import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Armchair, ChevronDown, Map as MapIcon, Ticket } from 'lucide-react'
import { useEventStock } from '@/hooks/useEventStock'
import { LAYOUT_LABEL, formatShortDate, formatShow, isOver, priceGroups } from '@/utils/eventFormat'
import { formatVND } from '@/utils/format'
import { cn } from '@/utils/utils'
import { paragraphImage } from '@/pages/Organizer/create/contentBlocks'
import Button from '@/components/common/Button'
import ContactOrganizer from './ContactOrganizer'
import EventGallery from './EventGallery'
import ReportEvent from './ReportEvent'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import { useMark } from '@/hooks/useMark'
import { useTranslation } from 'react-i18next'
import { tx } from '@/i18n'

/** Khung card có dải tiêu đề đen */
export function Panel({ id, title, action, children, className }) {
  return (
    <section id={id} className={cn('scroll-mt-40 overflow-hidden rounded-sm border border-line bg-surface', className)}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 className="font-display text-2xl font-medium">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

/* ---------- Điều khoản của Ban tổ chức (wizard, migration 0009) ---------- */
export function EventTerms({ terms }) {
  const { t } = useTranslation()
  if (!terms) return null
  return (
    <div role="region" aria-label={t('Điều khoản')}>
      <Panel id="dieu-khoan" title={t('Điều khoản')}>
        <div className="space-y-3 px-5 py-5 text-sm leading-relaxed sm:px-8">
          {terms.split(/\n\s*\n/).map((p) => (
            <p key={p.slice(0, 32)} className="whitespace-pre-line">
              {p}
            </p>
          ))}
        </div>
      </Panel>
    </div>
  )
}

/* ---------- Giới thiệu ---------- */
export function EventAbout({ event }) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const images = event.introImages || []
  const gallery = images.length > 3 // nhiều ảnh: gom thành lưới riêng để phần chữ không bị đẩy xuống quá xa
  return (
    <>
      <Panel id="gioi-thieu" title={t('Giới thiệu')}>
        <div className={cn('relative overflow-hidden px-5 py-6 sm:px-8', !expanded && 'max-h-[560px]')}>
          <h3 className="text-center font-display text-2xl font-medium tracking-tight sm:text-3xl">{event.title}</h3>
          <p className="mt-2 text-center font-semibold text-muted">
            {t('Diễn ra ngày')} {formatShortDate(event.start)} {t('tại')} {event.venue}
          </p>
          {images.length > 0 && !gallery && (
            <div className="mt-5 space-y-4">
              {images.map((src, i) => (
                <img
                  key={src}
                  src={src}
                  alt={t('Ảnh giới thiệu {{title}}', { title: event.title }) + (images.length > 1 ? ` (${i + 1}/${images.length})` : '')}
                  loading="lazy"
                  className="h-auto w-full rounded-sm border border-line bg-surface"
                />
              ))}
            </div>
          )}
          <div className="mt-5 space-y-3 text-[15px] leading-relaxed">
            {event.description.map((p, i) => {
              const src = paragraphImage(p)
              return src ? (
                <img key={`${i}-${src}`} src={src} alt={t('Ảnh giới thiệu {{title}}', { title: event.title })} loading="lazy" className="h-auto w-full rounded-sm border border-line bg-surface" />
              ) : (
                <p key={`${i}-${p.slice(0, 24)}`}>{p}</p>
              )
            })}
          </div>
          <h4 className="mt-6 font-bold">{t('Lưu ý khi tham gia')}</h4>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-muted">
            {event.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          {!expanded && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-surface to-transparent" />}
        </div>
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          className="flex w-full items-center justify-center gap-1.5 border-t border-line py-3 text-sm font-bold transition-colors hover:bg-bg"
        >
          {expanded ? t('Thu gọn') : t('Xem thêm')}
          <ChevronDown className={cn('size-4 transition-transform', expanded && '-scale-y-100')} />
        </button>
      </Panel>
      {gallery && (
        <Panel id="hinh-anh" title={t('Hình ảnh')}>
          <EventGallery images={images} title={event.title} />
        </Panel>
      )}
    </>
  )
}

/* ---------- Lịch diễn & thông tin vé ---------- */
const stockOf = (n) =>
  n === 0
    ? { label: tx('Hết vé'), cls: 'border-line text-muted' }
    : n < 20
      ? { label: tx('Còn {{n}}', { n }), cls: 'border-accent text-accent' }
      : { label: tx('Còn vé'), cls: 'border-ok text-ok' }

/** Bảng giá của một suất (số vé còn lại lấy từ máy chủ) */
function ShowTiers({ event, show }) {
  const { t } = useTranslation()
  const { event: live, loaded } = useEventStock(event, show.id)
  const groups = priceGroups(live.tiers)
  return (
    <div className="animate-pop px-5 pb-5">
      <p className="mb-2 flex items-center gap-2 text-xs font-semibold text-muted">
        <LayoutIcon layout={event.layout} /> {t(LAYOUT_LABEL[event.layout])}
      </p>
      <ul className="space-y-2">
        {groups.map((g) => {
          const stock = stockOf(g.remaining)
          return (
            <li key={g.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-sm border border-line bg-white px-4 py-3">
              {g.color && <span className="h-4 w-6 shrink-0 rounded border border-line" style={{ background: g.color }} />}
              <div className="min-w-0 flex-1 basis-32">
                <p className={cn('font-bold', g.remaining === 0 && 'text-muted')}>
                  {g.label}
                  {g.zones.length > 1 && <span className="ml-1.5 text-xs font-normal text-muted">{t('{{n}} khu', { n: g.zones.length })}</span>}
                </p>
                {g.perks && <p className="text-xs text-muted">{g.perks}</p>}
              </div>
              <span className={cn('text-lg font-semibold', g.remaining === 0 ? 'text-muted line-through' : 'text-ok')}>{formatVND(g.price)}</span>
              {loaded && <span className={cn('ml-auto w-20 rounded-sm border py-0.5 text-center tabular-nums text-[11px] font-semibold sm:ml-0', stock.cls)}>{stock.label}</span>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function LayoutIcon({ layout }) {
  const Icon = layout === 'zones' || layout === 'mixed' ? MapIcon : layout === 'seats' ? Armchair : Ticket
  return <Icon className="size-4" />
}

/** Lịch diễn: mỗi suất một dòng có nút "Mua vé ngay", bấm để xem bảng giá */
export function TicketInfo({ event, onBuy, onSale, saleClosed = false }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(() => (event.shows.find((s) => !s.closed) ?? event.shows[0])?.id)
  return (
    <Panel id="ve" title={event.shows.length > 1 ? t('Lịch diễn · {{length}} suất', { length: event.shows.length }) : t('Lịch diễn & giá vé')}>
      <ul>
        {event.shows.map((show) => {
          const isOpen = open === show.id
          const past = show.closed ?? show.start.getTime() < Date.now()
          return (
            <li key={show.id} className="border-b border-line last:border-b-0">
              <div className="flex flex-wrap items-center gap-3 px-5 py-4">
                <button type="button" onClick={() => setOpen(isOpen ? null : show.id)} aria-expanded={isOpen} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left font-bold">
                  <ChevronDown className={cn('size-4 shrink-0 transition-transform', isOpen && '-scale-y-100')} />
                  {formatShow(show)}
                </button>
                {past ? (
                  <span className="tabular-nums text-[11px] font-semibold text-muted">{isOver(show) ? t('ĐÃ DIỄN') : t('ĐANG DIỄN')}</span>
                ) : saleClosed ? (
                  <Button variant="light" size="sm" disabled>
                    {t('Đã đóng bán vé')}
                  </Button>
                ) : (
                  onSale && (
                    <Button variant="accent" size="sm" onClick={() => onBuy(show.id)}>
                      {t('Mua vé ngay')}
                    </Button>
                  )
                )}
              </div>
              {isOpen && <ShowTiers event={event} show={show} />}
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}

/* ---------- Ban tổ chức ---------- */
export function OrganizerInfo({ event, preview = false }) {
  const { t } = useTranslation()
  const { organizer } = event
  const [follow, toggleFollow] = useMark('organizers', preview ? null : organizer.id, { added: t('Đang theo dõi ban tổ chức'), removed: t('Đã bỏ theo dõi ban tổ chức') })
  return (
    <Panel id="ban-to-chuc" title={t('Ban tổ chức')}>
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <ImagePlaceholder ratio="1:1" showLabel={false} src={organizer.logoUrl} alt={`Logo ${organizer.name}`} className="w-20 shrink-0 rounded-sm border border-line" />
        <div className="flex-1">
          {organizer.id && !preview ? (
            <Link to={`/ban-to-chuc/ho-so/${organizer.id}`} className="font-display text-xl font-medium hover:text-accent hover:underline">
              {organizer.name}
            </Link>
          ) : (
            <p className="font-display text-xl font-medium">{organizer.name}</p>
          )}
          <p className="mt-1 text-sm text-muted">{organizer.bio}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <ContactOrganizer event={event} preview={preview} />
          {organizer.id && (
            <Button variant={follow ? 'light' : 'dark'} size="sm" disabled={preview} aria-pressed={follow} onClick={toggleFollow}>
              {follow ? t('Đang theo dõi') : t('Theo dõi')}
            </Button>
          )}
        </div>
      </div>
      {!preview && (
        <div className="border-t border-line px-5 py-1">
          <ReportEvent event={event} />
        </div>
      )}
    </Panel>
  )
}
