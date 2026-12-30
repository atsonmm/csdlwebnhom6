import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { POLICIES, POLICY_GROUPS } from '@/constants/policies'
import { cn } from '@/utils/utils'
import { PolicyContent } from '@/components/legal/Policy'
import Container from '@/components/common/Container'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '@/hooks/usePageTitle'

/** Trang văn bản pháp lý (điều khoản, chính sách, quy chế…) */
export default function PolicyPage({ id }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  usePageTitle(t(POLICIES[id].title))
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [id])

  return (
    <Container className="py-10 md:py-14">
      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        <nav aria-label={t('Văn bản pháp lý')} className="lg:sticky lg:top-40 lg:self-start">
          {/* Điện thoại: chọn nhanh văn bản */}
          <label className="block lg:hidden">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{t('Xem văn bản khác')}</span>
            <select
              value={id}
              onChange={(e) => navigate(POLICIES[e.target.value].path)}
              className="h-11 w-full rounded-sm border border-line bg-surface px-3 text-sm font-bold"
            >
              {POLICY_GROUPS.map((g) => (
                <optgroup key={g.title} label={g.title}>
                  {g.ids.map((key) => (
                    <option key={key} value={key}>
                      {POLICIES[key].title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          {/* Máy tính: danh sách theo nhóm */}
          <div className="hidden space-y-5 lg:block">
            {POLICY_GROUPS.map((g) => (
              <div key={g.title}>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{g.title}</p>
                <ul className="space-y-1.5">
                  {g.ids.map((key) => (
                    <li key={key}>
                      <Link
                        to={POLICIES[key].path}
                        aria-current={key === id ? 'page' : undefined}
                        className={cn(
                          'block rounded-sm border px-3 py-2 text-sm font-bold transition',
                          key === id ? 'border-accent bg-accent/10' : 'border-transparent hover:border-ink hover:bg-surface',
                        )}
                      >
                        {POLICIES[key].title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>
        <div className="max-w-3xl rounded-sm border border-line bg-surface p-6 sm:p-10">
          <PolicyContent id={id} />
        </div>
      </div>
    </Container>
  )
}
