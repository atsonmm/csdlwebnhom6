import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EventAbout } from './EventSections'

const base = { title: 'Đêm Nhạc', start: new Date('2026-12-12T19:00:00+07:00'), venue: 'Nhà hát', description: ['Giới thiệu'], notes: ['Lưu ý'] }

describe('EventAbout ảnh giới thiệu', () => {
  it('hiện đủ các ảnh theo thứ tự', () => {
    const urls = ['/api/uploads/' + 'a'.repeat(32) + '.jpg', '/api/uploads/' + 'b'.repeat(32) + '.png']
    render(<EventAbout event={{ ...base, introImages: urls }} />)
    const imgs = screen.getAllByRole('img')
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual(urls)
  })

  it('không có ảnh thì không hiện ảnh giả', () => {
    render(<EventAbout event={{ ...base, introImages: [] }} />)
    expect(screen.queryAllByRole('img')).toHaveLength(0)
  })
})

describe('EventAbout: ảnh nằm xen trong mô tả', () => {
  const A = '/api/uploads/' + 'c'.repeat(32) + '.jpg'
  it('hiện ảnh đúng vị trí giữa các đoạn chữ', () => {
    const { container } = render(<EventAbout event={{ ...base, introImages: [], description: ['Đoạn một', `![](${A})`, 'Đoạn hai'] }} />)
    const flow = container.querySelector('.space-y-3')
    expect([...flow.children].map((n) => (n.tagName === 'IMG' ? n.getAttribute('src') : n.textContent))).toEqual(['Đoạn một', A, 'Đoạn hai'])
  })

  it('URL ảnh ngoài sàn không bao giờ thành <img> (hiện như chữ thường)', () => {
    render(<EventAbout event={{ ...base, introImages: [], description: ['![](https://evil.example/x.jpg)'] }} />)
    expect(screen.queryAllByRole('img')).toHaveLength(0)
  })

  it('mã HTML / script do Ban tổ chức nhập chỉ là chữ, không thành thẻ (XSS lưu trữ)', () => {
    const evil = '<script>window.hong = 1</script><img src=x onerror="window.hong = 1">'
    const { container } = render(<EventAbout event={{ ...base, introImages: [], title: evil, venue: evil, notes: [evil], description: [evil] }} />)
    expect(container.querySelector('script, img, [onerror]')).toBeNull()
    expect(container.textContent).toContain(evil)
    expect(window.hong).toBeUndefined()
  })
})