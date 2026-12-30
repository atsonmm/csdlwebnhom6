import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { blogCategories, blogImage, blogPosts } from '@/constants/discover'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import Section from '@/components/common/Section'
import Tabs from '@/components/common/Tabs'

function FeaturedPost({ post }) {
  const { t } = useTranslation()
  return (
    <article className="group grid overflow-hidden border border-line bg-surface sm:grid-cols-[45%_1fr]">
      <div className="overflow-hidden">
        <ImagePlaceholder ratio="4:3" label={t('ẢNH BÀI VIẾT')} src={blogImage(post.id)} className="h-full transition-transform duration-500 group-hover:scale-[1.03]" />
      </div>
      <div className="flex flex-col p-5 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-accent">{t(post.kicker)}</p>
        <h3 className="mt-3 font-display text-2xl font-medium leading-[1.1] tracking-tight md:text-[30px]">{t(post.title)}</h3>
        <p className="mt-3 line-clamp-3 text-sm text-muted">{t(post.excerpt)}</p>
        <Link
          to={`/ban-tin/${post.id}`}
          className="mt-2 inline-flex min-h-11 items-center self-start text-sm font-semibold underline decoration-ink underline-offset-4 transition-colors hover:text-accent hover:decoration-accent sm:mt-auto"
        >
          {t('Đọc tiếp →')}
        </Link>
      </div>
    </article>
  )
}

function SidePost({ post }) {
  const { t } = useTranslation()
  return (
    <Link to={`/ban-tin/${post.id}`} className="group block border-t border-line pt-4 first:border-t-0 first:pt-0">
      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-accent">{t(post.kicker)}</p>
      <h4 className="mt-1.5 line-clamp-2 font-display text-xl font-medium leading-tight tracking-tight transition-colors group-hover:text-accent">
        {t(post.title)}
      </h4>
    </Link>
  )
}
/** Phần 9 · Bản tin TicketNow */
export default function BlogSection() {
  const { t } = useTranslation()
  const [cat, setCat] = useState('all')
  const posts = cat === 'all' ? blogPosts : blogPosts.filter((p) => p.cat === cat)
  const [featured, ...rest] = posts

  return (
    <Section
      id="blog"
      title={t('Bản tin TicketNow')}
      action={<Tabs items={blogCategories} value={cat} onChange={setCat} size="sm" label={t('Chuyên mục')} className="hidden md:flex md:justify-end" />}
    >
      {/* Mobile: tab cuộn ngang */}
      <div className="-mx-4 mb-5 overflow-x-auto px-4 pb-1 no-scrollbar sm:-mx-6 sm:px-6 md:hidden">
        <Tabs items={blogCategories} value={cat} onChange={setCat} size="sm" label={t('Chuyên mục')} className="w-max flex-nowrap" />
      </div>

      <div key={cat} className="grid animate-pop gap-6 lg:grid-cols-[1.75fr_1fr]">
        {featured && <FeaturedPost post={featured} />}
        <div className="flex flex-col gap-5">
          {rest.slice(0, 3).map((p) => (
            <SidePost key={p.id} post={p} />
          ))}
          <Link to={cat === 'all' ? '/ban-tin' : `/ban-tin?muc=${cat}`} className="inline-flex min-h-11 items-center self-start text-sm font-semibold underline decoration-ink underline-offset-4 hover:text-accent">
            {t('Xem tất cả bản tin →')}
          </Link>
          {rest.length === 0 && (
            <p className="border border-dashed border-line p-4 text-sm text-muted">
              {t('Chưa có thêm bài trong chuyên mục này.')}
            </p>
          )}
        </div>
      </div>
    </Section>
  )
}
