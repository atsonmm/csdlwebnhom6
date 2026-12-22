import { afterEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import en from './en.json'

const vars = (s) => [...s.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort()

describe('i18n', () => {
  afterEach(() => i18n.changeLanguage('vi'))

  it('mặc định tiếng Việt: t() trả về nguyên khóa', () => {
    expect(i18n.t('Tất cả')).toBe('Tất cả')
    expect(i18n.t('Tìm thấy {{count}} sự kiện', { count: 3 })).toBe('Tìm thấy 3 sự kiện')
  })

  it('đổi sang EN dịch được, chưa dịch thì giữ tiếng Việt', async () => {
    await i18n.changeLanguage('en')
    expect(i18n.t('Tất cả')).toBe('All')
    expect(i18n.t('Tìm thấy {{count}} sự kiện', { count: 3 })).toBe('Found 3 events')
    expect(i18n.t('Câu chưa có bản dịch')).toBe('Câu chưa có bản dịch')
  })

  it('mọi bản dịch giữ đủ các biến {{…}} của khóa', () => {
    const bad = Object.entries(en).filter(([k, v]) => vars(k).join() !== vars(v).join())
    expect(bad).toEqual([])
  })
})
