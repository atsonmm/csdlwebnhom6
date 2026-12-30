import { useState } from 'react'
import { ArrowLeft, CalendarDays, Filter, MapPin, Repeat, Ticket } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/context/AuthProvider'
import { useEventResale } from '@/hooks/useResale'
import { holdResale, rememberPick } from '@/services/checkout'
import ResaleBuyDialog from '@/components/resale/ResaleBuyDialog'
import ResaleListingCard, { showLabel } from '@/components/resale/ResaleListingCard'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import { useToast } from '@/components/common/Toast'
import { formatEventDate, slugPath } from '@/utils/eventFormat'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '@/hooks/usePageTitle'

// Sắp xếp: theo giá, A–Z (tên hạng vé), thời gian đăng. A–Z sắp ngay trên trình duyệt (máy chủ trả theo giá)
const SORTS = [
  { id: 'price_asc', label: 'Giá thấp → cao' },
  { id: 'price_desc', label: 'Giá cao → thấp' },
  { id: 'name_asc', label: 'Tên A → Z' },
  { id: 'newest', label: 'Mới đăng' },
]
const selectCls = 'h-11 md:h-9 rounded-full border border-bg/25 bg-[#17261e] px-3 text-sm font-semibold text-bg outline-none focus:border-bg'

/** Thẻ sự kiện đầu trang kiểu vé xé: thông tin bên trái, poster bên phải */
function EventTicket({ event: e }) {
  const { t: tr } = useTranslation()
  return (
    <div className="relative grid overflow-hidden rounded-sm bg-[#17261e] text-bg md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="flex flex-col gap-3 p-5 sm:p-7">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-sm bg-ok px-2 py-0.5 text-xs font-bold text-white">
          <Repeat className="size-3.5" /> {tr('Bán lại vé')}
        </span>
        <h1 className="font-display text-2xl font-medium leading-tight sm:text-4xl">{e.title}</h1>
        {e.start && (
          <p className="flex items-center gap-2 text-sm font-semibold text-bg/90">
            <CalendarDays className="size-4 shrink-0" /> {e.startTime} – {e.endTime}, {formatEventDate(new Date(e.start))}
          </p>
        )}
        <p className="flex items-start gap-2 text-sm">
          <MapPin className="mt-0.5 size-4 shrink-0 text-bg/80" />
          <span>
            <b className="text-bg">{e.venue}</b>
            <span className="block text-xs text-bg/70">{e.address}</span>
          </span>
        </p>
        <Link to={slugPath(e.slug)} className="mt-auto inline-flex min-h-11 w-fit items-center gap-1 text-sm font-semibold text-bg underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" /> {tr('Trang sự kiện / mua vé thường')}
        </Link>
      </div>
      {/* đường xé giữa thẻ */}
      <span aria-hidden className="absolute left-[40%] top-[-14px] hidden size-7 -translate-x-1/2 rounded-full bg-[#0f1a14] md:block" />
      <span aria-hidden className="absolute bottom-[-14px] left-[40%] hidden size-7 -translate-x-1/2 rounded-full bg-[#0f1a14] md:block" />
      <div className="relative min-h-48 border-dashed border-bg/20 md:border-l">
        {e.posterUrl ? (
          <img src={e.posterUrl} alt={`Poster ${e.title}`} className="absolute inset-0 size-full object-cover" />
        ) : (
          <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-accent/70 via-dark to-dark">
            <Ticket className="size-16 text-bg/40" />
          </div>
        )}
      </div>
    </div>
  )
}

/** Trang /su-kien/:slug/ban-lai — danh sách vé bán lại của MỘT sự kiện (theo mẫu Ticketbox, có lọc / sắp xếp) */
export default function EventResalePage() {
  const { t: tr } = useTranslation()
  const { slug } = useParams()
  const { user, openAuth } = useAuth()
  const [filters, setFilters] = useState({ show: '', tier: '', sort: 'price_asc', partial: false })
  const { data, loading, error, reload } = useEventResale(slug, { ...filters, sort: filters.sort === 'name_asc' ? 'price_asc' : filters.sort })
  const navigate = useNavigate()
  const toast = useToast()
  const [picking, setPicking] = useState(null) // tin đang mở hộp thoại
  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const startBuy = (l) => {
    if (!user) return openAuth('login')
    setPicking(l)
  }
  // Giữ chỗ 15 phút rồi đi tiếp luồng đặt vé thường (/dat-ve/:orderId/cau-hoi → thanh-toan); lỗi (vừa bị người khác giữ…) → báo + tải lại danh sách
  const holdAndGo = async (listing, choice) => {
    try {
      const hold = await holdResale(listing.id, choice)
      rememberPick(hold.id, `${slugPath(slug)}/ban-lai`)
      navigate(`/dat-ve/${hold.id}/cau-hoi`)
    } catch (err) {
      toast(err.message)
      setPicking(null)
      reload()
    }
  }

  usePageTitle(data && `${tr('Vé bán lại')}: ${data.event.title}`)
  if (!data && loading) return <Container className="py-20 text-center text-sm text-muted">{tr('Đang tải…')}</Container>
  if (!data && error) {
    return (
      <Container className="py-20 text-center text-sm">
        {error}{' '}
        <button type="button" className="font-bold underline" onClick={reload}>
          {tr('Thử lại')}
        </button>
      </Container>
    )
  }
  if (!data) return null
  const listings =
    filters.sort === 'name_asc'
      ? [...data.listings].sort((a, b) => (a.tier?.name || '').localeCompare(b.tier?.name || '', 'vi') || a.price - b.price)
      : data.listings

  return (
    <div className="bg-[#0f1a14] pb-12 text-bg">
      {picking && (
        <ResaleBuyDialog
          listing={picking}
          onClose={() => setPicking(null)}
          onContinue={(choice) => holdAndGo(picking, choice)}
        />
      )}
      <Container className="py-6 md:py-10">
        <EventTicket event={data.event} />
      </Container>

      <div className="border-y border-bg/10 bg-[#13201a]">
        <Container className="flex flex-wrap items-center justify-between gap-3 py-4">
          <h2 className="font-display text-2xl font-medium">{tr('Danh sách vé bán lại')}</h2>
          <div className="flex flex-wrap items-center gap-2">
            {data.shows.length > 1 && (
              <select aria-label={tr('Suất diễn')} className={selectCls} value={filters.show} onChange={set('show')}>
                <option value="">{tr('Tất cả suất')}</option>
                {data.shows.map((s) => (
                  <option key={s.id} value={s.id}>
                    {showLabel(s.start, s.startTime)}
                  </option>
                ))}
              </select>
            )}
            <span className="inline-flex items-center gap-1 text-xs font-bold text-bg/70">
              <Filter className="size-3.5" /> {tr('Bộ lọc')}
            </span>
            <select aria-label={tr('Sắp xếp')} className={selectCls} value={filters.sort} onChange={set('sort')}>
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {tr(s.label)}
                </option>
              ))}
            </select>
            <label className="flex h-11 items-center gap-2 rounded-full md:h-9 border border-bg/25 px-3 text-sm font-semibold">
              <input type="checkbox" className="size-4 accent-ok" checked={filters.partial} onChange={set('partial')} aria-label={tr('Chỉ tin cho mua lẻ')} />
              {tr('Mua lẻ')}
            </label>
          </div>
        </Container>
      </div>

      <Container className="pt-6">
        {data.listings.length === 0 ? (
          <div className="rounded-sm border border-dashed border-bg/25 p-10 text-center">
            <p className="font-semibold">{tr('Chưa có vé bán lại phù hợp.')}</p>
            <p className="mt-1 text-sm text-bg/70">{tr('Thử bỏ bộ lọc, hoặc mua vé thường nếu sự kiện còn mở bán.')}</p>
            <Button as={Link} to={slugPath(data.event.slug)} variant="accent" className="mt-4">
              {tr('Mua vé thường')}
            </Button>
          </div>
        ) : (
          <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {listings.map((l) => (
                <ResaleListingCard key={l.id} listing={l} onBuy={startBuy} />
              ))}
            </div>
          </div>
        )}
      </Container>
    </div>
  )
}
