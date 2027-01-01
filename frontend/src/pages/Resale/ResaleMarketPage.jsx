import { Repeat, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { cities, inCity } from '@/constants/discover'
import { useResaleEvents } from '@/hooks/useResale'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatEventDate, slugPath } from '@/utils/eventFormat'
import { formatVND } from '@/utils/format'
import { normalizeVi } from '@/utils/utils'
import Breadcrumb from '@/components/common/Breadcrumb'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import LoadError from '@/components/common/LoadError'
import { skeletonCards } from '@/components/common/Skeleton'

const SORTS = [
  { id: 'ngay', label: 'Sắp diễn trước' },
  { id: 'gia', label: 'Giá thấp → cao' },
]
const selectCls = 'h-11 rounded-sm border border-line bg-surface px-3 text-sm font-semibold text-ink outline-none focus:border-accent'
const gridCls = 'mt-6 grid grid-cols-1 gap-5 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'

/** Thẻ một sự kiện đang có vé bán lại; bấm vào → danh sách vé bán lại của sự kiện đó */
function ResaleEventCard({ event: e }) {
  const { t } = useTranslation()
  return (
    <article className="h-full">
      <Link to={`${slugPath(e.slug)}/ban-lai`} className="group flex h-full flex-col border border-line bg-surface transition-transform duration-200 hover:-translate-y-0.5">
        <ImagePlaceholder ratio="16:10" label={t('ẢNH SỰ KIỆN')} src={e.bannerUrl || e.posterUrl} alt="" />
        <div className="flex-1 px-4 pb-3 pt-3.5">
          <h2 className="line-clamp-2 font-display text-lg font-medium leading-tight tracking-tight transition-colors group-hover:text-accent">{e.title}</h2>
          <p className="mt-1.5 text-xs text-muted">{e.startTime}, {formatEventDate(new Date(e.start))}</p>
          <p className="mt-0.5 text-xs text-muted">{e.venue}, {e.city}</p>
        </div>
        <p className="flex items-center justify-between gap-2 border-t border-line px-4 py-3 text-xs">
          <span>{t('Từ')} <span className="text-base font-semibold">{formatVND(e.minPrice)}</span></span>
          <span className="inline-flex items-center gap-1 font-semibold text-ok"><Repeat aria-hidden className="size-3.5" /> {t('{{n}} vé', { n: e.resaleCount })}</span>
        </p>
      </Link>
    </article>
  )
}

/** Trang /ve-ban-lai: mọi sự kiện đang có vé bán lại. Bộ lọc nằm trên địa chỉ nên bấm Back vẫn còn: ?q= &tp= &sap= */
export default function ResaleMarketPage() {
  const { t } = useTranslation()
  usePageTitle(t('Vé đang bán lại'))
  const { data, loading, error, reload } = useResaleEvents()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const city = cities.some((c) => c.id === params.get('tp')) ? params.get('tp') : ''
  const sort = params.get('sap') === 'gia' ? 'gia' : 'ngay'
  const set = (key) => (e) => {
    const { value } = e.target
    setParams((old) => {
      const next = new URLSearchParams(old)
      if (value && value !== 'ngay') next.set(key, value)
      else next.delete(key)
      return next
    }, { replace: true })
  }

  const all = data?.events || []
  const words = normalizeVi(q).split(/\s+/).filter(Boolean)
  const list = all.filter((e) => (!city || inCity(city, e.city)) && words.every((w) => normalizeVi(e.title).includes(w)))
  if (sort === 'gia') list.sort((a, b) => a.minPrice - b.minPrice) // máy chủ đã xếp theo ngày diễn

  return (
    <Container className="py-6 md:py-10">
      <Breadcrumb current={t('Vé đang bán lại')} />
      <h1 className="font-display text-4xl font-medium tracking-tight md:text-5xl">{t('Vé đang bán lại')}</h1>
      <p className="mt-2 max-w-xl text-sm text-muted">{t('Vé do khách khác nhượng lại, giá không cao hơn giá gốc. Mua xong bạn nhận mã vé mới.')}</p>

      {error ? (
        <LoadError onRetry={reload} className="mt-8" />
      ) : !data || loading ? (
        <div className={gridCls}>{skeletonCards('ticket', 4)}</div>
      ) : all.length === 0 ? (
        <div className="mt-8 border border-dashed border-line bg-surface p-8 text-center">
          <p className="font-semibold">{t('Hiện chưa có vé nào đang bán lại.')}</p>
          <Button as={Link} to="/" variant="accent" className="mt-4">{t('Về trang chủ')}</Button>
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input type="search" aria-label={t('Tìm theo tên sự kiện')} placeholder={t('Tìm theo tên sự kiện')} autoComplete="off" value={q} onChange={set('q')}
                className="h-11 w-full rounded-sm border border-line bg-surface pl-11 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-accent" />
            </div>
            <select aria-label={t('Thành phố')} className={selectCls} value={city} onChange={set('tp')}>
              <option value="">{t('Tất cả thành phố')}</option>
              {cities.map((c) => <option key={c.id} value={c.id}>{t(c.name)}</option>)}
            </select>
            <select aria-label={t('Sắp xếp')} className={selectCls} value={sort} onChange={set('sap')}>
              {SORTS.map((s) => <option key={s.id} value={s.id}>{t(s.label)}</option>)}
            </select>
          </div>
          <p role="status" className="mt-4 text-sm text-muted">{t('Tìm thấy {{count}} sự kiện', { count: list.length })}</p>
          {list.length ? (
            <div className={gridCls}>{list.map((e) => <ResaleEventCard key={e.slug} event={e} />)}</div>
          ) : (
            <div className="mt-6 border border-dashed border-line bg-surface p-8 text-center text-sm">
              <p className="text-muted">{t('Không có vé bán lại nào khớp bộ lọc.')}</p>
              <Button variant="light" className="mt-4" onClick={() => setParams({}, { replace: true })}>{t('Xoá bộ lọc')}</Button>
            </div>
          )}
        </>
      )}
    </Container>
  )
}
