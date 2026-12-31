import { useTranslation } from 'react-i18next'
import { Bone } from '@/components/common/Skeleton'

/** Khung chờ của trang sự kiện, cùng bố cục với EventHero */
export default function EventSkeleton() {
  const { t } = useTranslation()
  return (
    <div data-skeleton="event">
      <p role="status" className="sr-only">{t('Đang tải…')}</p>
      <div className="grid rounded-sm border border-line bg-surface lg:grid-cols-[minmax(340px,0.85fr)_1.6fr]">
        <Bone image className="order-1 aspect-video lg:order-2 lg:aspect-auto lg:min-h-[440px]" />
        <div className="order-2 flex flex-col p-5 sm:p-7 lg:order-1">
          <Bone className="h-6 w-32" />
          <Bone className="mt-3 h-9 w-full" />
          <Bone className="mt-2 h-9 w-2/3" />
          <Bone className="mt-5 h-4 w-3/4" />
          <Bone className="mt-3 h-4 w-3/5" />
          <div className="mt-6 flex gap-2 lg:mt-auto lg:pt-8">
            <Bone className="h-9 w-20" />
            <Bone className="h-9 w-24" />
          </div>
          <div className="mt-4 border-t border-line pt-4">
            <Bone className="h-11 w-1/2" />
            <Bone className="mt-4 h-12 w-full max-lg:hidden" />
          </div>
        </div>
      </div>
    </div>
  )
}
