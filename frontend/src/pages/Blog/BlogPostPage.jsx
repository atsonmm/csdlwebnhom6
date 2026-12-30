import { ArrowLeft, ChevronRight } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { blogCategories, blogImage, blogPosts } from '@/constants/discover'
import Container from '@/components/common/Container'
import ImagePlaceholder from '@/components/common/ImagePlaceholder'
import NotFoundPage from '../NotFound/NotFoundPage'
import { PostCard } from './BlogListPage'
import { usePageTitle } from '@/hooks/usePageTitle'

/** Một bài bản tin: /ban-tin/:id */
export default function BlogPostPage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const post = blogPosts.find((p) => p.id === id)
  usePageTitle(post && t(post.title))
  if (!post) return <NotFoundPage />
  const cat = blogCategories.find((c) => c.id === post.cat)
  const related = blogPosts.filter((p) => p.cat === post.cat && p.id !== post.id).slice(0, 3)

  return (
    <Container className="py-6 md:py-10">
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <Link to="/" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">{t('Trang chủ')}</Link>
        <ChevronRight className="size-3.5" />
        <Link to="/ban-tin" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">{t('Bản tin')}</Link>
        <ChevronRight className="size-3.5" />
        <Link to={`/ban-tin?muc=${post.cat}`} className="inline-flex min-h-11 items-center hover:text-ink hover:underline">{t(cat?.label)}</Link>
      </nav>

      <article className="mx-auto max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-accent">{t(post.kicker)} · {post.date}</p>
        <h1 className="mt-3 font-display text-3xl font-medium leading-tight tracking-tight md:text-5xl">{t(post.title)}</h1>
        <p className="mt-4 text-lg text-muted">{t(post.excerpt)}</p>
        <ImagePlaceholder ratio="16:9" label={t('ẢNH BÀI VIẾT')} src={blogImage(post.id)} className="mt-6 border border-line" />
        <div className="mt-6 space-y-4 text-base leading-relaxed">
          {post.body.map((p) => (
            <p key={p.slice(0, 40)}>{t(p)}</p>
          ))}
        </div>
        <Link to="/ban-tin" className="mt-8 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline underline-offset-4 hover:text-accent">
          <ArrowLeft className="size-4" /> {t('Tất cả bản tin')}
        </Link>
      </article>

      {related.length > 0 && (
        <section className="mt-12 border-t border-line pt-8">
          <h2 className="font-display text-2xl font-medium">{t('Bài cùng chuyên mục')}</h2>
          <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        </section>
      )}
    </Container>
  )
}
