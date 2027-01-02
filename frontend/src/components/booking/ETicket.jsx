import { useRef, useState } from 'react'
import { CalendarDays, Download, MapPin, Printer, Video, QrCode as QrIcon, ReceiptText, Ticket } from 'lucide-react'
import { Link } from 'react-router-dom'
import { eventPath, formatEventDate, isOver, slugPath } from '@/utils/eventFormat'
import { formatVND } from '@/utils/format'
import { joinLink } from '@/utils/joinLink'
import { downloadTicketImage, savableTickets, waitingRefund } from '@/utils/ticketImage'
import { cn } from '@/utils/utils'
import { PAYMENT_METHOD_LABEL } from '@/constants/rules'
import { useEventImage } from '@/hooks/useEventImage'
import { useToast } from '@/components/common/Toast'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import GiftTicket from './GiftTicket'
import QrCode from './QrCode'
import ResellLink from './ResellLink'
import ResendTickets from './ResendTickets'
import TicketQrSheet from './TicketQrSheet'
import { useTranslation } from 'react-i18next'
import { tx } from '@/i18n'

const pad = (n) => String(n).padStart(2, '0')
const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
/** "19:05 08/11" theo giờ máy người xem */
const checkedTime = (iso) => {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
}

/** Nhãn nhỏ viền 1px ở đầu thẻ vé */
function Chip({ tone = 'muted', children }) {
  const cls = { ok: 'border-ok text-ok', danger: 'border-danger text-danger', muted: 'border-line text-muted' }[tone]
  return <span className={cn('inline-flex h-6 items-center rounded-sm border px-2 text-[11px] font-semibold uppercase tracking-[0.06em]', cls)}>{children}</span>
}

/** Mã check-in + trạng thái của MỘT vé (hạng, ghế, số thứ tự đã có ở trên) */
function TicketInfo({ ticket }) {
  const { t: tr } = useTranslation()
  return (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{tr('Mã vé')}</p>
      <p className="mt-1 text-lg font-semibold uppercase tracking-[0.1em] tabular-nums">{ticket.code}</p>
      <p className={cn('mt-1 text-xs font-semibold', ticket.checkedInAt ? 'text-muted' : 'text-ok')}>
        {ticket.checkedInAt ? tr('Đã check-in lúc {{v0}}', { v0: checkedTime(ticket.checkedInAt) }) : tr('Chưa check-in · hợp lệ')}
      </p>
    </>
  )
}

/** Lưu vé thành ảnh PNG: mở được khi ở cổng không có mạng */
function SaveImage({ order, ticket }) {
  const { t: tr } = useTranslation()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try {
      await downloadTicketImage(order, ticket, tr)
    } catch {
      toast(tr('Chưa tải được ảnh vé, vui lòng thử lại'))
    }
    setBusy(false)
  }
  return (
    <button type="button" onClick={save} disabled={busy} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent hover:underline disabled:opacity-50">
      <Download aria-hidden className="size-4" /> {tr('Tải ảnh vé')}
    </button>
  )
}

/** Cuống QR (đường đứt nét bên trái): QR lớn, dễ quét */
function QrPanel({ order, ticket, size, dim, online, className, onShow }) {
  const { t: tr } = useTranslation()
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 border-t border-dashed border-line bg-bg/60 p-6', className)}>
      <QrCode value={ticket.code} size={size} className={cn('shrink-0 bg-white', dim && 'opacity-40')} />
      <p className="text-center text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{online ? tr('Sự kiện Online') : tr('Quét mã tại cổng')}</p>
      <button type="button" onClick={onShow} className="h-11 w-full rounded-sm border border-ink px-4 text-sm font-semibold transition-colors hover:bg-ink hover:text-bg">{tr('Hiện mã')}</button>
      {savableTickets(order).includes(ticket) && <SaveImage order={order} ticket={ticket} />}
    </div>
  )
}

/** Đơn không còn hiệu lực (sự kiện bị huỷ → hoàn tiền, hoặc đơn bị huỷ): dòng thông báo thay cho vé */
function voidNotice(order) {
  if (order.kind === 'gift') return order.eventStatus === 'cancelled' ? tx('Sự kiện đã huỷ') : tx('Đơn đã huỷ')
  if (order.status === 'refunded') {
    const who = order.cancelledBy === 'admin' ? tx('Sàn đã gỡ sự kiện') : order.eventStatus === 'cancelled' ? tx('Sự kiện đã huỷ') : tx('Đơn đã hoàn tiền')
    return `${who} · ${tx('Đã hoàn')} ${formatVND(order.refundAmount ?? order.total)}`
  }
  return tx('Đơn đã huỷ')
}

/** Cột ảnh sự kiện (poster/banner nếu có, không thì ảnh giữ chỗ) kèm nhãn ngày ở góc */
function EventImage({ order, start, dim }) {
  const { t: tr } = useTranslation()
  const src = useEventImage(order.slug)
  return (
    <div className="relative min-h-[150px] overflow-hidden bg-dark md:min-h-full">
      <ImagePlaceholder ratio={null} tone="dark" src={src} alt={order.title} showLabel={false} className={dim ? 'opacity-60' : ''}>
        {!src && <Ticket aria-hidden className="absolute left-1/2 top-1/2 size-14 -translate-x-1/2 -translate-y-1/2 text-bg/30" strokeWidth={1.25} />}
      </ImagePlaceholder>
      <div className="absolute left-0 top-4 bg-surface px-3 py-2 text-center leading-none shadow-sm">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{tr(WEEKDAY[start.getDay()])}</p>
        <p className="mt-1 font-display text-3xl font-medium">{pad(start.getDate())}</p>
        <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">
          {tr('THG')} {pad(start.getMonth() + 1)}
        </p>
      </div>
    </div>
  )
}

/** Nhãn của vé không còn là của mình, đang đăng bán hoặc đang chờ hoàn tiền */
const lockedLabel = (order, ticket, tr) => (ticket.giftedTo ? tr('Đã tặng') : ticket.transferredAt ? tr('Đã bán lại') : waitingRefund(order) ? tr('Chờ hoàn tiền') : tr('Đang bán lại'))

/** Vé đã tặng / bán lại (hết hiệu lực) hoặc đang đăng bán (tạm khoá): không hiện QR / mã — chỉ trạng thái */
function LockedPanel({ order, ticket }) {
  const { t: tr } = useTranslation()
  const sold = Boolean(ticket.transferredAt)
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 border-t border-dashed border-line bg-bg/60 p-6 text-center md:col-span-2 xl:col-span-1 xl:border-l xl:border-t-0">
      {ticket.giftedTo ? (
        <>
          <p className="text-sm font-semibold text-ok">{tr('Đã tặng')}</p>
          <p className="break-all text-xs text-muted">{ticket.giftedTo}</p>
        </>
      ) : sold ? (
        <p className="text-sm font-semibold text-ok">{tr('Đã bán lại')}{ticket.resale?.price ? tr(' · nhận {{v0}}', { v0: formatVND(ticket.resale.price) }) : ''}</p>
      ) : waitingRefund(order) ? (
        <>
          <p className="text-sm font-semibold text-accent">{tr('Chờ hoàn tiền')}</p>
          <p className="text-xs text-muted">{tr('Mã QR tạm ẩn trong lúc TicketNow xét yêu cầu.')}</p>
          <Link to={`/ve-cua-toi/${order.id}`} className="inline-flex min-h-11 w-fit items-center text-xs font-semibold underline decoration-ink underline-offset-4 hover:text-accent hover:decoration-accent">
            {tr('Xem yêu cầu')}
          </Link>
        </>
      ) : (
        <>
          <p className="text-sm font-semibold text-accent">{tr('Đang bán lại ·')} {ticket.resale.listingId}</p>
          <p className="text-xs text-muted">{tr('Mã QR tạm ẩn cho tới khi bán xong hoặc gỡ tin.')}</p>
          <Link to="/ban-lai-ve" className="inline-flex min-h-11 w-fit items-center text-xs font-semibold underline decoration-ink underline-offset-4 hover:text-accent hover:decoration-accent">
            {tr('Quản lý tin')}
          </Link>
        </>
      )}
    </div>
  )
}
/** Vé sự kiện online: nút mở link tham gia, hoặc phần hướng dẫn nếu Ban tổ chức không ghi link */
function JoinOnline({ info }) {
  const { t: tr } = useTranslation()
  const url = joinLink(info)
  return (
    <div className="mt-4">
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-sm bg-accent px-6 font-semibold text-white md:h-11 md:w-auto">
          <Video aria-hidden className="size-5" /> {tr('Vào tham gia')}
        </a>
      )}
      {/* Chỉ có đúng một link thì nút là đủ; có thêm chữ (mật khẩu, hướng dẫn) thì hiện nguyên văn */}
      {(!url || /\s/.test(info.trim())) && (
        <p className={cn('break-words whitespace-pre-line text-sm', url ? 'mt-2 text-muted' : 'font-semibold')}>{info || tr('Ban tổ chức chưa thêm link tham gia. Bạn xem lại vé trước giờ diễn nhé.')}</p>
      )}
    </div>
  )
}

/** Khối thông tin: ngày giờ, địa điểm, hạng vé/ghế, giá vé */
function Facts({ order, ticket, start }) {
  const { t: tr } = useTranslation()
  return (
    <dl className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">
      <div>
        <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
          <CalendarDays aria-hidden className="size-3.5" /> {tr('Ngày giờ')}
        </dt>
        <dd className="mt-1 text-sm font-semibold leading-snug">
          {order.startTime} – {order.endTime}, {formatEventDate(start)}
        </dd>
      </div>
      <div>
        <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
          <MapPin aria-hidden className="size-3.5" /> {tr('Địa điểm')}
        </dt>
        <dd className="mt-1 text-sm font-semibold leading-snug">
          {order.venue}
          <span className="block text-xs font-normal text-muted">{order.address}</span>
        </dd>
      </div>
      {ticket ? (
        <>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{tr('Hạng vé')}</dt>
            <dd className="mt-1 text-sm font-semibold leading-snug">
              {ticket.name}
              {ticket.seat && <span className="block text-xs font-normal text-muted">{ticket.seat}</span>}
            </dd>
          </div>
          {typeof ticket.price === 'number' && order.kind !== 'gift' && (
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{tr('Giá vé')}</dt>
              <dd className="mt-1 text-sm font-semibold leading-snug tabular-nums">{formatVND(ticket.price)}</dd>
            </div>
          )}
        </>
      ) : (
        <>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{tr('Hạng vé')}</dt>
            <dd className="mt-1 text-sm font-semibold leading-snug">
              {order.items.map((i) => (
                <span key={i.tierId} className="block">
                  {i.name} <span className="font-normal text-muted">× {i.qty}</span>
                </span>
              ))}
            </dd>
          </div>
          {order.kind !== 'gift' && (
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{tr('Đã thanh toán')}</dt>
              <dd className="mt-1 text-sm font-semibold leading-snug tabular-nums">{formatVND(order.total)}</dd>
            </div>
          )}
        </>
      )}
    </dl>
  )
}

/** Mở trang chi tiết đơn / hoá đơn và trang in vé: mỗi đơn một lần */
function OrderLinks({ order }) {
  const { t: tr } = useTranslation()
  const cls = 'inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent hover:underline'
  return (
    <div className="flex flex-wrap gap-x-6">
      <Link to={`/ve-cua-toi/${order.id}`} className={cls}><ReceiptText aria-hidden className="size-4" /> {tr('Chi tiết đơn')}</Link>
      {savableTickets(order).length > 0 && (
        <Link to={`/ve-cua-toi/${order.id}/in-ve`} className={cls}><Printer aria-hidden className="size-4" /> {tr('In vé / Lưu PDF')}</Link>
      )}
      <ResendTickets order={order} className={cls} />
    </div>
  )
}

/** Dòng tổng đơn (chỉ hiện ở thẻ đầu tiên của đơn): tổng tiền, phương thức, mã giảm giá */
function OrderSummary({ order }) {
  const { t: tr } = useTranslation()
  if (order.kind === 'gift') {
    return <p className="mt-4 break-words border-t border-line pt-3 text-xs text-muted">{tr('Vé được tặng bởi {{from}}', { from: order.giftFrom || '—' })}</p>
  }
  return (
    <p className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-line pt-3 text-xs text-muted">
      <span>
        {tr(PAYMENT_METHOD_LABEL[order.method])}
        {order.discount > 0 && (
          <span className="text-ok">
            {' '}
            · {tr('Mã')} {order.coupon} −{formatVND(order.discount)}
          </span>
        )}
      </span>
      <span className="tabular-nums">
        {tr('Tổng đơn')} <b className="font-semibold text-ink">{formatVND(order.total)}</b>
      </span>
    </p>
  )
}

/** Tiêu đề thẻ: nhãn trạng thái + mã đơn + tên sự kiện */
function CardHead({ order, chip, extra, linked }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {chip}
        <span className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">{extra}</span>
      </div>
      <h3 className="mt-3 font-display text-3xl font-medium leading-tight tracking-tight">
        {linked ? (
          <Link to={order.slug ? slugPath(order.slug) : eventPath(order.title)} className="transition-colors hover:text-accent">
            {order.title}
          </Link>
        ) : (
          <span className="text-ink/60">{order.title}</span>
        )}
      </h3>
    </>
  )
}

/** MỘT vé = MỘT thẻ (mẫu C): ảnh sự kiện | thông tin vé | cuống QR lớn.
    Ba cột chỉ từ xl: ở lg trang đã có cột bộ lọc bên trái, chia ba thì phần chữ còn khoảng 100px */
function TicketCard({ order, ticket, index, total, start, isPast }) {
  const { t: tr } = useTranslation()
  const locked = Boolean(ticket.transferredAt) || ticket.resale?.status === 'listed' || waitingRefund(order)
  const used = Boolean(ticket.checkedInAt)
  const [showCode, setShowCode] = useState(false)
  const opener = useRef(null) // nút vừa bấm: đóng mã thì trả con trỏ về đúng nút đó
  const openCode = (e) => {
    opener.current = e.currentTarget
    setShowCode(true)
  }
  const closeCode = () => {
    setShowCode(false)
    opener.current?.focus()
  }
  return (
    <article className={cn('overflow-hidden rounded-sm border border-line bg-surface', ((isPast && used) || locked) && 'opacity-80')}>
      <div className="grid md:grid-cols-[280px_1fr] xl:grid-cols-[280px_1fr_300px]">
        <EventImage order={order} start={start} dim={isPast || locked} />
        <div className="min-w-0 p-5 sm:p-7">
          <CardHead
            order={order}
            linked
            chip={isPast ? <Chip>{tr('Đã diễn')}</Chip> : locked ? <Chip>{lockedLabel(order, ticket, tr)}</Chip> : used ? <Chip>{tr('Đã check-in')}</Chip> : <Chip tone="ok">{tr('Hợp lệ')}</Chip>}
            extra={
              <>
                {tr('VÉ')} {index + 1}/{total} · {tr('MÃ ĐƠN ·')} {order.id}
                {order.kind === 'resale' ? tr(' · MUA LẠI') : order.kind === 'gift' ? tr(' · ĐƯỢC TẶNG') : ''}
              </>
            }
          />
          {/* Điện thoại: đứng ở cổng là mở được mã ngay, không phải cuộn hết thẻ */}
          {order.isOnline && !locked && !isPast && <JoinOnline info={order.joinInfo || ''} />}
          {!order.isOnline && !locked && !isPast && (
            <button type="button" onClick={openCode} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-sm bg-accent font-semibold text-white md:hidden">
              <QrIcon aria-hidden className="size-5" /> {tr('Mở mã QR')}
            </button>
          )}
          <Facts order={order} ticket={ticket} start={start} />
          {!locked && (
            <div className="mt-5 border-t border-dashed border-line pt-4">
              <TicketInfo ticket={ticket} />
              <div className="mt-2 flex flex-wrap gap-x-6">
                <GiftTicket order={order} ticket={ticket} />
                <ResellLink order={order} ticket={ticket} />
              </div>
            </div>
          )}
          {index === 0 && <><OrderSummary order={order} /><OrderLinks order={order} /></>}
        </div>
        {locked ? <LockedPanel order={order} ticket={ticket} /> : <QrPanel order={order} ticket={ticket} size={220} dim={isPast} online={order.isOnline} onShow={openCode} className="md:col-span-2 xl:col-span-1 xl:border-l xl:border-t-0" />}
      {showCode && <TicketQrSheet ticket={ticket} order={order} onClose={closeCode} />}
      </div>
    </article>
  )
}

/** Đơn không còn hiệu lực: MỘT thẻ cho cả đơn với khối thông báo thay cho QR */
function VoidCard({ order, start }) {
  const { t: tr } = useTranslation()
  return (
    <article className="overflow-hidden rounded-sm border border-line bg-surface opacity-80">
      <div className="grid md:grid-cols-[280px_1fr]">
        <EventImage order={order} start={start} dim />
        <div className="min-w-0">
          <div className="p-5 sm:p-7">
            <CardHead order={order} chip={<Chip tone="danger">{order.status === 'refunded' ? tr('Đã hoàn') : tr('Đã huỷ')}</Chip>} extra={<>{tr('MÃ ĐƠN ·')} {order.id}</>} />
            <Facts order={order} start={start} />
          </div>
          <div className="border-t border-dashed border-line bg-danger/10 p-5 sm:p-6">
            <p className="text-lg font-semibold text-danger">{voidNotice(order)}</p>
            {order.cancelReason && <p className="mt-1 text-sm">{tr('Lý do:')} {order.cancelReason}</p>}
            <p className="mt-1 text-xs text-muted">{tr('Vé của đơn này không còn giá trị check-in.')}</p>
            <OrderLinks order={order} />
          </div>
        </div>
      </div>
    </article>
  )
}

/** Vé điện tử của một đơn: mỗi vé một thẻ riêng (có QR riêng); đơn đã huỷ/hoàn là một thẻ thông báo */
export default function ETicket({ order }) {
  const start = new Date(order.start)
  const tickets = order.tickets || []
  const isPast = isOver(order)
  if (order.status !== 'paid' || tickets.length === 0) return <VoidCard order={order} start={start} />
  return (
    <div className="space-y-7">
      {tickets.map((tk, i) => (
        <TicketCard key={tk.code} order={order} ticket={tk} index={i} total={tickets.length} start={start} isPast={isPast} />
      ))}
    </div>
  )
}