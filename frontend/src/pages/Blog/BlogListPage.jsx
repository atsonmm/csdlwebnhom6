import { ChevronRight } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { blogCategories, blogImage, blogPosts } from '@/constants/discover'
import Container from '@/components/common/Container'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import Tabs from '@/components/common/Tabs'
import { usePageTitle } from '@/hooks/usePageTitle'

/** Thẻ bài viết trong danh sách bản tin */
export function PostCard({ post }) {
  const { t } = useTranslation()
  return (
    <Link to={`/ban-tin/${post.id}`} className="group flex flex-col overflow-hidden border border-line bg-surface transition hover:-translate-y-0.5">
      <div className="overflow-hidden">
        <ImagePlaceholder ratio="16:9" label={t('ẢNH BÀI VIẾT')} src={blogImage(post.id)} className="transition-transform duration-500 group-hover:scale-[1.03]" />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-accent">
          {t(post.kicker)} · {post.date}
        </p>
        <h2 className="mt-2 line-clamp-2 font-display text-xl font-medium leading-tight tracking-tight group-hover:text-accent">{t(post.title)}</h2>
        <p className="mt-2 line-clamp-3 text-sm text-muted">{t(post.excerpt)}</p>
      </div>
    </Link>
  )
}

/** Trang riêng cho bản tin: /ban-tin?muc=su-kien|bi-kip|uu-dai */
export default function BlogListPage() {
  const { t } = useTranslation()
  usePageTitle(t('Bản tin'))
  const [params, setParams] = useSearchParams()
  const cat = blogCategories.some((c) => c.id === params.get('muc')) ? params.get('muc') : 'all'
  const posts = cat === 'all' ? blogPosts : blogPosts.filter((p) => p.cat === cat)
  const setCat = (id) => setParams(id === 'all' ? {} : { muc: id }, { replace: true })

  return (
    <Container className="py-6 md:py-10">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-muted">
        <Link to="/" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">{t('Trang chủ')}</Link>
        <ChevronRight className="size-3.5" />
        <span className="font-semibold text-ink">{t('Bản tin')}</span>
      </nav>
      <h1 className="font-display text-4xl font-medium tracking-tight md:text-5xl">{t('Bản tin TicketNow')}</h1>
      <p className="mt-2 text-sm text-muted">{t('Tin sự kiện, bí kíp đi show và ưu đãi mới nhất.')}</p>

      <div className="-mx-4 mt-6 overflow-x-auto px-4 pb-1 no-scrollbar sm:mx-0 sm:px-0">
        <Tabs items={blogCategories} value={cat} onChange={setCat} size="sm" label={t('Chuyên mục')} className="w-max flex-nowrap" />
      </div>

      <div key={cat} className="mt-8 grid animate-pop gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {posts.map((p) => (
          <PostCard key={p.id} post={p} />
        ))}
      </div>
    </Container>
  )
}
