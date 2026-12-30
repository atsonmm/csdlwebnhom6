import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { expect, test } from 'vitest'
import BlogSection from '@/components/sections/BlogSection'
import { blogImage, blogPosts } from '@/constants/discover'
import BlogListPage from './BlogListPage'
import BlogPostPage from './BlogPostPage'

const srcs = (box) => [...box.querySelectorAll('img')].map((i) => i.getAttribute('src'))

test('bài nào cũng có ảnh riêng', () => {
  const all = blogPosts.map((p) => blogImage(p.id))
  expect(all.every(Boolean)).toBe(true)
  expect(new Set(all).size).toBe(blogPosts.length)
})

test('danh sách bản tin hiện ảnh từng bài, không còn khung trống', () => {
  const { container } = render(<MemoryRouter><BlogListPage /></MemoryRouter>)
  expect(srcs(container)).toEqual(blogPosts.map((p) => blogImage(p.id)))
  expect(screen.queryByText(/ẢNH BÀI VIẾT/)).not.toBeInTheDocument()
})

test('trang bài viết hiện đúng ảnh của bài', () => {
  const { container } = render(
    <MemoryRouter initialEntries={['/ban-tin/hang-cho-mua-ve']}>
      <Routes><Route path="/ban-tin/:id" element={<BlogPostPage />} /></Routes>
    </MemoryRouter>,
  )
  expect(srcs(container.querySelector('article'))).toEqual([blogImage('hang-cho-mua-ve')])
})

test('bài nổi bật ở trang chủ có ảnh', () => {
  const { container } = render(<MemoryRouter><BlogSection /></MemoryRouter>)
  expect(srcs(container)).toEqual([blogImage(blogPosts[0].id)])
})
