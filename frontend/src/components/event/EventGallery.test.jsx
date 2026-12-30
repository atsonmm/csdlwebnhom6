import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { EventAbout } from './EventSections'

const base = { title: 'Đêm Nhạc', start: new Date('2026-12-12T19:00:00+07:00'), venue: 'Nhà hát', description: ['Giới thiệu'], notes: ['Lưu ý'] }
const urls = (n) => Array.from({ length: n }, (_, i) => `/api/uploads/${String(i).padStart(32, '0')}.jpg`)

it('từ 4 ảnh trở lên thì gom vào mục Hình ảnh riêng, mỗi ảnh một lần', () => {
  render(<EventAbout event={{ ...base, introImages: urls(12) }} />)
  expect(screen.getByRole('heading', { name: 'Hình ảnh' })).toBeInTheDocument()
  expect(screen.getAllByRole('img').map((i) => i.getAttribute('src'))).toEqual(urls(12))
})

it('3 ảnh trở xuống vẫn nằm trong Giới thiệu', () => {
  render(<EventAbout event={{ ...base, introImages: urls(3) }} />)
  expect(screen.queryByRole('heading', { name: 'Hình ảnh' })).toBeNull()
  expect(screen.getAllByRole('img')).toHaveLength(3)
})

it('bấm ảnh để xem lớn, đổi ảnh vòng tròn bằng nút và phím, Esc để đóng', () => {
  render(<EventAbout event={{ ...base, introImages: urls(4) }} />)
  fireEvent.click(screen.getByRole('button', { name: 'Xem ảnh 4' }))
  const box = screen.getByRole('dialog')
  const shown = () => within(box).getByRole('img').getAttribute('src')
  expect(shown()).toBe(urls(4)[3])
  fireEvent.click(within(box).getByRole('button', { name: 'Ảnh sau' }))
  expect(shown()).toBe(urls(4)[0])
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
  expect(shown()).toBe(urls(4)[3])
  fireEvent.keyDown(document.body, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
})
