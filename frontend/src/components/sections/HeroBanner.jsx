import { Link } from 'react-router-dom'
import { eventPath, slugPath } from '@/utils/eventFormat'
import { useState } from 'react'
import { Swiper, SwiperSlide } from 'swiper/react'
import { A11y, Autoplay, Keyboard } from 'swiper/modules'
import 'swiper/css'
import { homeCards, useHome } from '@/hooks/useHome'
import { toHeroBanner } from '@/utils/cards'
import LoadError from '@/components/common/LoadError'
import { cn } from '@/utils/utils'
import Button from '@/components/common/Button'
import { Bone } from '@/components/common/Skeleton'
import Container from '@/components/common/Container'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import EventBadge from '@/components/cards/EventBadge'
import { useTranslation } from 'react-i18next'

/** Một banner toàn rộng: chữ và ảnh nằm hai phần riêng (máy tính: trái / phải, điện thoại: dưới / trên) để chữ không đè lên người trong ảnh */
function Banner({ banner }) {
  const { t } = useTranslation()
  return (
    <article className="group relative flex h-full flex-col overflow-hidden bg-dark text-white md:h-[600px]">
      <div className="relative h-56 shrink-0 overflow-hidden sm:h-80 md:absolute md:inset-y-0 md:left-[44%] md:right-0 md:h-auto">
        <ImagePlaceholder
          ratio={null}
          tone="dark"
          label={t('ẢNH BANNER · 4:3')}
          src={banner.wide}
          alt={banner.title}
          showLabel={false}
          eager
          className="transition-transform duration-700 group-hover:scale-[1.02]"
        />
      </div>
      {/* Mép ảnh tan dần vào nền chữ; nằm ngoài khung ảnh và lấn qua mép 2px để không lộ vạch mờ */}
      <div aria-hidden className="absolute inset-x-0 top-[calc(11rem+2px)] h-12 bg-gradient-to-t from-dark from-5% to-transparent sm:top-[calc(17rem+2px)] md:inset-y-0 md:left-[calc(44%-2px)] md:right-auto md:h-auto md:w-28 md:bg-gradient-to-r" />
      <Container className="relative flex flex-1 flex-col pb-16 pt-4 md:justify-center md:py-16">
        <div className="md:w-[40%]">
          <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.12em] text-white/85">
            <EventBadge state={banner.state} label={banner.status} />
            <span>№ {banner.no}</span>
          </div>
          <h2 className="mt-4 text-balance font-display text-[36px] font-medium leading-[1.05] tracking-tight md:text-[40px] lg:text-5xl xl:text-6xl">{banner.title}</h2>
          <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-white/90 md:text-base">
            <span>
              <b className="font-semibold">
                {banner.weekday} · {banner.day} {banner.month}
              </b>{' '}
              · {banner.time}
            </span>
            <span>{banner.venue}</span>
          </p>
          <div className="mt-5 md:mt-7">
            <Button as={Link} to={banner.slug ? slugPath(banner.slug) : eventPath(banner.title)} variant="accent" size="lg">
              {t('Xem chi tiết →')}
            </Button>
          </div>
        </div>
      </Container>
    </article>
  )
}

function NavButton({ dir, onClick }) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      aria-label={dir === 'prev' ? t('Banner trước') : t('Banner tiếp theo')}
      onClick={onClick}
      className="mx-3 hidden size-11 place-items-center rounded-full border border-white/50 bg-black/30 text-xl text-white transition-colors hover:bg-white hover:text-ink md:grid"
    >
      {dir === 'prev' ? '‹' : '›'}
    </button>
  )
}

/** Khung chờ cùng cỡ với Banner để trang không nhảy khi ảnh về */
function HeroSkeleton() {
  const { t } = useTranslation()
  return (
    <div data-skeleton="hero" className="relative flex flex-col bg-dark md:h-[600px]">
      <p role="status" className="sr-only">{t('ĐANG TẢI…')}</p>
      <Bone image dark className="h-56 sm:h-80 md:absolute md:inset-y-0 md:left-[44%] md:right-0 md:h-auto" />
      <Container className="relative flex flex-1 flex-col pb-16 pt-4 md:justify-center md:py-16">
        <div className="md:w-[40%]">
          <Bone dark className="h-7 w-36" />
          <Bone dark className="mt-4 h-10 w-full lg:h-14" />
          <Bone dark className="mt-2 h-10 w-2/3 lg:h-14" />
          <Bone dark className="mt-4 h-5 w-3/4" />
          <Bone dark className="mt-5 h-12 w-36 md:mt-7" />
        </div>
      </Container>
    </div>
  )
}

/** Phần 2 · Hero slider */
export default function HeroBanner() {
  const { t } = useTranslation()
  const [swiper, setSwiper] = useState(null)
  const [active, setActive] = useState(0)
  const { sections, loading, error } = useHome()
  const heroBanners = homeCards(sections, 'hero').map(toHeroBanner)

  if (!loading && !error && !heroBanners.length) return null

  return (
    <section aria-label={t('Sự kiện nổi bật')}>
      {loading ? (
        <HeroSkeleton />
      ) : !heroBanners.length ? (
        <Container className="py-6 md:py-10">
          <div className="flex min-h-[300px] items-center justify-center border border-dashed border-line">
            <LoadError message={error} />
          </div>
        </Container>
      ) : (
        <div className="relative">
          <Swiper
            modules={[Autoplay, Keyboard, A11y]}
            onSwiper={setSwiper}
            onSlideChange={(s) => setActive(s.realIndex)}
            loop
            loopPreventsSliding={false} // bấm nhanh khi hiệu ứng trước chưa xong vẫn chuyển, không nuốt cú bấm
            keyboard={{ enabled: true }}
            autoplay={{ delay: 5000, disableOnInteraction: false, pauseOnMouseEnter: true }}
            slidesPerView={1}
            a11y={{ prevSlideMessage: t('Banner trước'), nextSlideMessage: t('Banner tiếp theo') }}
          >
            {heroBanners.map((b) => (
              <SwiperSlide key={b.id} className="!h-auto">
                <Banner banner={b} />
              </SwiperSlide>
            ))}
          </Swiper>

          {/* Mũi tên và chấm phân trang dạng vạch: chung một hàng vừa khít, để hàng vạch không phủ lên mũi tên và nuốt cú bấm */}
          <div className="absolute bottom-5 left-1/2 z-20 flex w-max -translate-x-1/2 items-center gap-2">
            <NavButton dir="prev" onClick={() => swiper?.slidePrev()} />
            {heroBanners.map((b, i) => (
              <button
                key={b.id}
                type="button"
                aria-label={t('Tới banner {{v0}}', { v0: i + 1 })}
                aria-current={active === i}
                onClick={() => swiper?.slideToLoop(i)}
                className="group grid h-11 w-11 place-items-center"
              >
                <span className={cn('block h-0.5 transition-all duration-300', active === i ? 'w-8 bg-white' : 'w-5 bg-white/45 group-hover:bg-white/80')} />
              </button>
            ))}
            <NavButton dir="next" onClick={() => swiper?.slideNext()} />
          </div>
        </div>
      )}
    </section>
  )
}
