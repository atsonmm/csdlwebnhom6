import { Fragment } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

const linkCls = 'inline-flex min-h-11 items-center hover:text-ink hover:underline'

/** Đường dẫn phân cấp, tự có "Trang chủ" ở đầu. parents: [{ label, to, long }] — long: chữ dài thì cắt "…"; current: tên trang đang xem */
export default function Breadcrumb({ parents = [], current }) {
  const { t } = useTranslation()
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-muted">
      <Link to="/" className={`${linkCls} shrink-0 whitespace-nowrap`}>{t('Trang chủ')}</Link>
      {parents.map((p) => (
        <Fragment key={p.to}>
          <ChevronRight aria-hidden className="size-3.5 shrink-0" />
          <Link to={p.to} title={p.long ? p.label : undefined} className={`${linkCls} ${p.long ? 'min-w-0' : 'shrink-0 whitespace-nowrap'}`}>
            {p.long ? <span className="truncate">{p.label}</span> : p.label}
          </Link>
        </Fragment>
      ))}
      <ChevronRight aria-hidden className="size-3.5 shrink-0" />
      <span aria-current="page" className="shrink-0 whitespace-nowrap font-semibold text-ink">{current}</span>
    </nav>
  )
}
