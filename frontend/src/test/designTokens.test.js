import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Bộ quét kiểu giao diện cũ ("vé giấy in"): bóng đổ cứng, thẻ nghiêng, viền dày,
 * bo tròn lớn, các tên màu cũ. Thư mục nào đã chuyển sang mẫu C thì thêm vào MIGRATED_DIRS.
 */
export const MIGRATED_DIRS = [''] // [''] = quét toàn bộ src (đã chuyển hết)

export const BANNED =
  /\b(?:shadow-hard|rotate-|rounded-(?:md|lg|xl|2xl|3xl)|border-(?:2|4))\b|\b(?:bg|text|border|ring|fill|stroke|from|to|via|divide|outline|decoration|accent|caret|placeholder)-(?:violet|blush|tomato|mustard|cobalt|forest|cream|paper|sand|ink-soft)\b/

const SRC = join(process.cwd(), 'src')

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return walk(p)
    return /\.(jsx|js)$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : []
  })
}

describe('design tokens (mẫu C)', () => {
  it('bộ quét nhận ra kiểu cũ', () => {
    expect(BANNED.test('bg-tomato shadow-hard')).toBe(true)
    expect(BANNED.test('-rotate-1 rounded-2xl border-2')).toBe(true)
    expect(BANNED.test('bg-accent text-ink border rounded-sm')).toBe(false)
  })

  it('thư mục đã chuyển không còn kiểu cũ', () => {
    const bad = []
    for (const f of walk(SRC)) {
      const rel = relative(SRC, f).split(sep).join('/')
      if (!MIGRATED_DIRS.some((d) => rel.startsWith(d))) continue
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (BANNED.test(line)) bad.push(`${rel}:${i + 1}  ${line.trim().slice(0, 90)}`)
      })
    }
    expect(bad, `\n${bad.join('\n')}`).toEqual([])
  })

  it('index.css và index.html không còn font/token cũ', () => {
    const css = readFileSync(join(SRC, 'styles', 'index.css'), 'utf8')
    const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8')
    expect(css + html).not.toMatch(/Bricolage|Be Vietnam|JetBrains|--shadow-hard|--color-(?:cream|paper|sand|ink-soft|tomato|mustard|forest|cobalt|violet|blush)/)
    expect(css).toMatch(/--color-accent: #1f4d3a/)
  })
})

/** Bộ chặn lỗi tương phản trong từng chuỗi class (chữ xanh rêu trên nền tối, nền xanh chữ tối, focus mất viền…) */
export function contrastProblems(cls) {
  const words = cls.split(/\s+/)
  const has = (c) => words.includes(c)
  const problems = []
  const dark = ['bg-ink', 'bg-dark', 'bg-dark-2', 'bg-[#0f1a14]', 'bg-[#17261e]'].some(has)
  if (dark && (has('text-accent') || has('text-ok'))) problems.push('chữ xanh rêu/xanh lá trên nền tối')
  if (has('bg-accent') && has('text-ink')) problems.push('nền xanh rêu với chữ tối')
  if (has('focus:border-line')) problems.push('focus:border-line trùng viền mặc định')
  if (dark && has('text-ink')) problems.push('chữ tối trên nền tối')
  return problems
}

describe('tương phản (mẫu C)', () => {
  it('bộ chặn nhận ra lỗi mẫu', () => {
    expect(contrastProblems('bg-ink text-accent')).toHaveLength(1)
    expect(contrastProblems('bg-accent text-ink px-3')).toHaveLength(1)
    expect(contrastProblems('border focus:border-line')).toHaveLength(1)
    expect(contrastProblems('bg-ink text-bg')).toHaveLength(0)
    expect(contrastProblems('bg-accent text-white')).toHaveLength(0)
  })

  it('không chuỗi class nào trong src mắc lỗi tương phản', () => {
    const bad = []
    const strRe = /(["'`])((?:\\.|(?!\1)[^\\])*?)\1/gs
    for (const f of walk(SRC)) {
      const rel = relative(SRC, f).split(sep).join('/')
      const text = readFileSync(f, 'utf8')
      for (const m of text.matchAll(strRe)) {
        const body = m[2]
        if (!/\s/.test(body) || body.includes('${')) continue
        const p = contrastProblems(body)
        if (p.length) bad.push(`${rel}  [${p.join(', ')}]  ${body.slice(0, 80)}`)
      }
    }
    expect(bad, `\n${bad.join('\n')}`).toEqual([])
  })

  it('Button có biến thể danger/dangerLight và toHeroBanner mang theo poster', async () => {
    const btn = readFileSync(join(SRC, 'components/common/Button.jsx'), 'utf8')
    expect(btn).toMatch(/danger: 'bg-danger text-white/)
    expect(btn).toMatch(/dangerLight: 'border border-danger/)
    const { toHeroBanner } = await import('@/utils/cards')
    const { fixture } = await import('@/test/fixtures')
    const hero = fixture('home').sections.hero[0]
    expect(toHeroBanner({ ...hero, posterUrl: '/api/uploads/x.jpg' }).poster).toBe('/api/uploads/x.jpg')
  })
})