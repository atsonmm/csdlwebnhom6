import { useCallback, useEffect, useState } from 'react'
import { BellRing, Heart, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import LoginGate from '@/components/auth/LoginGate'
import TicketCard from '@/components/cards/TicketCard'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import { useToast } from '@/components/common/Toast'
import AccountLayout from '@/components/layout/AccountLayout'
import { useAuth } from '@/context/AuthProvider'
import { usePageTitle } from '@/hooks/usePageTitle'
import { api } from '@/services/api'
import { toTicketCard } from '@/utils/cards'

/** Một nhóm thẻ sự kiện, mỗi thẻ có nút bỏ khỏi danh sách */
function EventGroup({ title, note, events, removeLabel, onRemove }) {
  return (
    <section aria-label={title}>
      <h2 className="font-display text-2xl font-medium">{title}</h2>
      {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      <div className="mt-4 grid grid-cols-1 gap-5 min-[480px]:grid-cols-2 xl:grid-cols-3">
        {events.map((e) => (
          <div key={e.slug} className="flex flex-col">
            <div className="flex-1">
              <TicketCard event={toTicketCard(e)} />
            </div>
            <button
              type="button"
              aria-label={`${removeLabel}: ${e.title}`}
              onClick={() => onRemove(e.slug)}
              className="flex min-h-11 items-center justify-center gap-1.5 border border-t-0 border-line bg-surface text-sm font-semibold text-muted transition-colors hover:text-danger"
            >
              <X className="size-4" /> {removeLabel}
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}

/** Trang /da-luu: sự kiện đã lưu, sự kiện đang chờ mở bán, Ban tổ chức đang theo dõi */
export default function SavedPage() {
  const { t } = useTranslation()
  usePageTitle(t('Đã lưu'))
  const { user, ready } = useAuth()
  const toast = useToast()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const userId = user?.id

  const load = useCallback(() => {
    setError(null)
    return api('/saved').then(setData).catch((e) => setError(e.message))
  }, [])
  useEffect(() => {
    if (userId) load()
  }, [userId, load])

  if (!ready) return <Container className="py-20 text-center text-sm text-muted">{t('Đang tải…')}</Container>
  if (!user) {
    return (
      <Container className="py-12">
        <LoginGate title={t('Đăng nhập để xem mục đã lưu')} desc={t('Sự kiện bạn lưu và Ban tổ chức bạn theo dõi nằm trong tài khoản, mở máy nào cũng thấy.')} />
      </Container>
    )
  }

  const remove = (kind) => async (id) => {
    try {
      await api(`/saved/${kind}/${encodeURIComponent(id)}`, { method: 'DELETE' })
      setData((d) => ({ ...d, [kind]: d[kind].filter((x) => (x.slug ?? x.id) !== id) }))
    } catch (e) {
      toast(e.message)
    }
  }
  const empty = data && !data.events.length && !data.reminders.length && !data.organizers.length

  return (
    <AccountLayout title={t('Đã lưu')}>
      {error ? (
        <div role="alert" className="rounded-sm border border-danger bg-danger/10 p-4 text-sm">
          {error}{' '}
          <button type="button" className="min-h-11 font-bold underline" onClick={load}>
            {t('Thử lại')}
          </button>
        </div>
      ) : !data ? (
        <p className="text-sm text-muted">{t('Đang tải…')}</p>
      ) : empty ? (
        <div className="rounded-sm border border-dashed border-line p-8 text-center">
          <Heart className="mx-auto size-8 text-accent" aria-hidden />
          <p className="mt-3 font-semibold">{t('Bạn chưa lưu gì.')}</p>
          <p className="mt-1 text-sm text-muted">{t('Bấm Lưu ở trang sự kiện để xem lại sau, hoặc bật nhắc để nhận email khi mở bán.')}</p>
          <Button as={Link} to="/" variant="accent" className="mt-5">
            {t('Khám phá sự kiện')}
          </Button>
        </div>
      ) : (
        <div className="space-y-10">
          {data.reminders.length > 0 && (
            <EventGroup
              title={t('Đang chờ mở bán')}
              note={<><BellRing className="mr-1 inline size-4" aria-hidden />{t('Bạn sẽ nhận email tại {{email}} khi mở bán.', { email: user.email })}</>}
              events={data.reminders}
              removeLabel={t('Tắt nhắc')}
              onRemove={remove('reminders')}
            />
          )}
          {data.events.length > 0 && (
            <EventGroup title={t('Sự kiện đã lưu')} events={data.events} removeLabel={t('Bỏ lưu')} onRemove={remove('events')} />
          )}
          {data.organizers.length > 0 && (
            <section aria-label={t('Ban tổ chức đang theo dõi')}>
              <h2 className="font-display text-2xl font-medium">{t('Ban tổ chức đang theo dõi')}</h2>
              <ul className="mt-4 divide-y divide-line rounded-sm border border-line bg-surface">
                {data.organizers.map((o) => (
                  <li key={o.id} className="flex items-center gap-3 px-4 py-3">
                    <ImagePlaceholder ratio="1:1" showLabel={false} src={o.logoUrl} alt="" className="w-11 shrink-0 rounded-sm border border-line" />
                    <Link to={`/ban-to-chuc/ho-so/${o.id}`} className="flex min-h-11 min-w-0 flex-1 items-center font-semibold hover:text-accent hover:underline">
                      <span className="truncate">{o.orgName}</span>
                    </Link>
                    <Button variant="light" size="sm" aria-label={`${t('Bỏ theo dõi')}: ${o.orgName}`} onClick={() => remove('organizers')(o.id)}>
                      {t('Bỏ theo dõi')}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </AccountLayout>
  )
}
