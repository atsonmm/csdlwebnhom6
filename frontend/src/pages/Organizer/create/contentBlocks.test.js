import { describe, expect, it } from 'vitest'
import { IMAGE_PARAGRAPH, contentStats, imageBlock, paragraphImage, parseContent, serializeContent, textBlock } from './contentBlocks'

const A = '/api/uploads/' + 'a'.repeat(32) + '.jpg'
const B = '/api/uploads/' + 'b'.repeat(32) + '.png'

describe('nội dung giới thiệu xen kẽ chữ - ảnh', () => {
  it('đọc description: đoạn chữ liền nhau gộp một khối, ảnh là khối riêng, giữ đúng thứ tự', () => {
    const blocks = parseContent(`Mở đầu\n\nĐoạn hai\n\n![](${A})\n\nKết thúc`)
    expect(blocks.map((b) => b.type)).toEqual(['text', 'image', 'text'])
    expect(blocks[0].text).toBe('Mở đầu\n\nĐoạn hai')
    expect(blocks[1].url).toBe(A)
    expect(blocks[2].text).toBe('Kết thúc')
  })

  it('ghi lại giống hệt (vòng đọc - ghi) và bỏ khối rỗng', () => {
    const src = `Mở đầu\n\n![](${A})\n\nKết thúc`
    expect(serializeContent(parseContent(src))).toBe(src)
    expect(serializeContent([textBlock('  '), imageBlock(null), textBlock('Chỉ còn đây')])).toBe('Chỉ còn đây')
  })

  it('sự kiện cũ: ảnh introImages đứng trước chữ, bỏ trùng', () => {
    const blocks = parseContent('Mô tả cũ', [A, B, A])
    expect(blocks.map((b) => (b.type === 'image' ? b.url : b.text))).toEqual([A, B, 'Mô tả cũ'])
  })

  it('chỉ chấp nhận ảnh do sàn upload: URL ngoài hoặc đuôi lạ là đoạn chữ thường', () => {
    expect(paragraphImage(`![](${A})`)).toBe(A)
    expect(paragraphImage('![](https://evil.example/x.jpg)')).toBeNull()
    expect(paragraphImage('![](/api/uploads/' + 'a'.repeat(32) + '.svg)')).toBeNull()
    expect(IMAGE_PARAGRAPH.test('![](/api/uploads/../../etc/passwd.jpg)')).toBe(false)
    const blocks = parseContent('![](https://evil.example/x.jpg)')
    expect(blocks).toHaveLength(1)
    expect(blocks[0].type).toBe('text')
  })

  it('đủ nội dung = đủ chữ hoặc có ảnh; luôn có ít nhất một khối', () => {
    expect(parseContent('')).toHaveLength(1)
    expect(contentStats(parseContent(`![](${A})`))).toEqual({ textLength: 0, images: 1 })
    expect(contentStats(parseContent('Một đoạn chữ'))).toEqual({ textLength: 12, images: 0 })
  })
})