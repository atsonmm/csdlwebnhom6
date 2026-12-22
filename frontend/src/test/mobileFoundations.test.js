import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()
const read = (p) => readFileSync(join(ROOT, p), 'utf8')

describe('nền tảng điện thoại', () => {
  it('index.html: viewport-fit=cover và liên kết manifest', () => {
    const html = read('index.html')
    expect(html).toMatch(/viewport-fit=cover/)
    expect(html).toMatch(/<link[^>]+rel="manifest"[^>]+manifest\.webmanifest/)
  })

  it('manifest: cài được như app (TicketNow, standalone, màu xanh rêu)', () => {
    const m = JSON.parse(read('public/manifest.webmanifest'))
    expect(m).toMatchObject({ name: 'TicketNow', short_name: 'TicketNow', display: 'standalone', start_url: '/', theme_color: '#1f4d3a', background_color: '#f0ece2' })
    expect(m.icons.some((i) => i.src === '/icon.svg' && /maskable/.test(i.purpose))).toBe(true)
  })

  it('index.css: tiện ích vùng an toàn, vùng chạm 44px, chặn kéo-giãn; ô nhập ≥ 16px trên điện thoại', () => {
    const css = read('src/styles/index.css')
    for (const u of ['pb-safe', 'pt-safe', 'px-safe', 'tap-44', 'no-overscroll']) expect(css, u).toMatch(new RegExp(`@utility ${u}\\b`))
    expect(css).toMatch(/env\(safe-area-inset-bottom/)
    expect(css).toMatch(/@media \(max-width: 639px\)[\s\S]*font-size: 16px/)
  })

  it('Button: vùng chạm ≥ 44px trên điện thoại, nhỏ lại từ màn hình md', () => {
    const btn = read('src/components/common/Button.jsx')
    expect(btn).toMatch(/xs: 'h-11 [^']*md:h-7/)
    expect(btn).toMatch(/sm: 'h-11 [^']*md:h-8/)
    const icon = read('src/components/common/IconButton.jsx')
    expect(icon).toMatch(/size-11/)
  })
})