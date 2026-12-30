import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { schedules } from '@/constants/discover'
import { eventPath, slugPath } from '@/utils/eventFormat'
import { homeCards, useHome } from '@/hooks/useHome'
import { toScheduleItem } from '@/utils/cards'
import { formatK } from '@/utils/format'
import { Bone } from '@/components/common/Skeleton'
import EmptyNote from '@/components/common/EmptyNote'
import Section from '@/components/common/Section'
import Tabs from '@/components/common/Tabs'

const TABS = [
  { id: 'weekend', label: 'Cuối tuần này' },
  { id: 'month', label: 'Tháng này' },
]

/** Phần 7 · "Cuối tuần này đi đâu?" — lịch diễn dạng bảng: ngày giờ | tên | địa điểm | giá | nút */
export default function WeekendSchedule() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [tab, setTab] = useState('weekend')
  const { sections, loading } = useHome()
  if (!loading && TABS.every(({ id }) => homeCards(sections, `schedule-${id}`).length === 0)) return null // cả hai tab trống, hoặc tải lỗi (banner đầu trang đã báo)
  const data = { ...schedules[tab], items: homeCards(sections, `schedule-${tab}`).map((c) => toScheduleItem(c, tab)) }

  return (
    <Section id="cuoi-tuan">
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">{t(data.sheet)}</p>
          <h2 key={data.heading} className="mt-2 animate-pop font-display text-3xl font-medium leading-tight tracking-tight md:text-[44px]">
            {t(data.heading)}
          </h2>
        </div>
        <Tabs items={TABS} value={tab} onChange={setTab} label={t('Khoảng thời gian')} />
      </div>

      <ul key={tab} className="mt-8 animate-pop border-t-2 border-ink">
        {loading && [1, 2, 3, 4].map((i) => (
          <li key={i} aria-hidden data-skeleton="schedule" className="flex items-center gap-4 border-b border-line py-5 sm:gap-6">
            <Bone className="h-9 w-14 shrink-0 sm:w-[86px]" />
            <Bone className="h-7 flex-1" />
            <Bone className="h-11 w-14 shrink-0" />
          </li>
        ))}
        {data.items.map((item) => (
          <li
            key={item.id}
            className="grid grid-cols-[72px_1fr_auto] items-center gap-x-4 border-b border-line py-5 transition-colors hover:bg-surface sm:grid-cols-[110px_1fr_220px_110px_auto] sm:gap-x-6"
          >
            <p className="text-[13px] font-semibold leading-tight text-accent">
              {item.day}
              <span className="block text-muted"> {item.time}</span>
            </p>
            <div className="min-w-0">
              <Link
                to={item.slug ? slugPath(item.slug) : eventPath(item.title)}
                className="-my-3 line-clamp-2 py-3 text-lg font-semibold leading-tight tracking-tight transition-colors hover:text-accent md:text-2xl"
              >
                {item.title}
              </Link>
              <p className="mt-1 text-sm text-muted sm:hidden">
                {item.venue} · <span className="font-semibold text-ink">{formatK(item.price)}</span>
              </p>
            </div>
            <p className="hidden text-sm text-ink-2 sm:block">{item.venue}</p>
            <p className="hidden text-sm font-semibold sm:block">{formatK(item.price)}</p>
            <button
              type="button"
              onClick={() => navigate(`${item.slug ? slugPath(item.slug) : eventPath(item.title)}#ve`)}
              aria-label={t('Đặt vé {{title}}', { title: item.title })}
              className="press flex h-11 min-w-14 items-center justify-center rounded-sm bg-ink px-4 text-sm font-semibold text-bg hover:bg-accent"
            >
              {t('Đặt')}
            </button>
          </li>
        ))}
      </ul>
      {!loading && data.items.length === 0 && <EmptyNote className="border-t-0">{t('Chưa có lịch diễn nào trong thời gian này.')}</EmptyNote>}
    </Section>
  )
}