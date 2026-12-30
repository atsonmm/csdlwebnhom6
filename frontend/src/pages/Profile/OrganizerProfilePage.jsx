import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import TicketCard from '@/components/cards/TicketCard'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import { useToast } from '@/components/common/Toast'
import { useAuth } from '@/context/AuthProvider'
import { api } from '@/services/api'
import { toTicketCard } from '@/utils/cards'
import NotFoundPage from '../NotFound/NotFoundPage'
import { fmtDate } from './ProfilePage'
import { usePageTitle } from '@/hooks/usePageTitle'

/** Trang công khai của một Ban tổ chức: /ban-to-chuc/ho-so/:id — giới thiệu + các sự kiện đang bán */
export default function OrganizerProfilePage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const toast = useToast()
  const { requireAuth } = useAuth()
  const [state, setState] = useState({ id: null, data: null, error: null })
  const [follow, setFollow] = useState(false)

  useEffect(() => {
    let alive = true
    api(`/organizers/${id}`)
      .then((d) => alive && setState({ id, data: d, error: null }))
      .catch((e) => alive && setState({ id, data: null, error: e }))
    return () => {
      alive = false
    }
  }, [id])

  usePageTitle(state.id === id && state.data?.organizer.orgName)
  if (state.id !== id) return <Container className="py-20 text-center text-sm text-muted">{t('Đang tải…')}</Container>
  if (state.error?.status === 404) return <NotFoundPage />
  if (state.error) return <Container className="py-20 text-center text-sm text-muted">{state.error.message}</Container>
  const { organizer: org, events } = state.data

  return (
    <Container className="py-6 md:py-10">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-muted">
        <Link to="/" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">{t('Trang chủ')}</Link>
        <ChevronRight className="size-3.5" />
        <span className="font-semibold text-ink">{t('Ban tổ chức')}</span>
      </nav>

      <section className="flex flex-col gap-5 rounded-sm border border-line bg-surface p-5 sm:flex-row sm:items-center sm:p-7">
        <ImagePlaceholder ratio="1:1" showLabel={false} src={org.logoUrl} alt={`Logo ${org.orgName}`} className="w-24 shrink-0 rounded-sm border border-line" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">{t('Ban tổ chức')}</p>
          <h1 className="mt-1 font-display text-3xl font-medium tracking-tight md:text-4xl">{org.orgName}</h1>
          <p className="mt-2 text-sm text-muted">{org.description || t('Chưa có giới thiệu.')}</p>
          <p className="mt-2 text-xs text-muted">
            {t('Tham gia TicketNow từ')} {fmtDate(org.createdAt)} · {events.length} {t('sự kiện đang bán')}
          </p>
        </div>
        <Button
          variant={follow ? 'light' : 'dark'}
          onClick={() =>
            requireAuth(() => {
              setFollow((f) => !f)
              toast(follow ? t('Đã bỏ theo dõi ban tổ chức') : t('Đang theo dõi ban tổ chức'))
            })
          }
        >
          {follow ? t('Đang theo dõi') : t('Theo dõi')}
        </Button>
      </section>

      <h2 className="mt-10 font-display text-2xl font-medium">{t('Sự kiện đang bán')}</h2>
      {events.length ? (
        <div className="mt-5 grid grid-cols-1 gap-5 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {events.map((e) => (
            <TicketCard key={e.slug} event={toTicketCard(e)} />
          ))}
        </div>
      ) : (
        <p className="mt-5 border border-dashed border-line bg-surface p-8 text-center text-sm text-muted">{t('Ban tổ chức chưa có sự kiện nào đang bán.')}</p>
      )}
    </Container>
  )
}
