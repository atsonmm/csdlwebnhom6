import { describe, expect, test } from 'vitest'
import { countFilters, eventListPath, filterEvents, readEventFilter, sortEvents } from './eventFilter'

const ev = (slug, over = {}) => ({ slug, start: '2026-12-30T19:30:00+07:00', minPrice: 300_000, city: 'Hà Nội', saleState: 'on-sale', ...over })
const slugs = (list, filter, now) => filterEvents(list, filter, now).map((e) => e.slug)

describe('địa chỉ ↔ bộ lọc', () => {
  test('đi và về giữ nguyên', () => {
    const f = { category: 'nhac-song', query: '', day: 'tu-chon', from: '2026-12-01', to: '2026-12-31', price: '200-500', city: 'Hà Nội', status: 'dang-ban', sort: 'gia-tang', page: 2 }
    expect(readEventFilter(new URLSearchParams(eventListPath(f).split('?')[1]))).toEqual(f)
    expect(countFilters(f)).toBe(4)
  })

  test('không lọc gì → /su-kien; bỏ "Tự chọn ngày" thì bỏ luôn từ–đến', () => {
    expect(eventListPath()).toBe('/su-kien')
    expect(eventListPath({ day: 'hom-nay', from: '2026-12-01' })).toBe('/su-kien?ngay=hom-nay')
  })

  test('giá trị lạ coi như không chọn', () => {
    const f = readEventFilter(new URLSearchParams('danh-muc=x&ngay=x&gia=x&trang-thai=x&sap-xep=x&trang=-1&tu=2026-12-01'))
    expect(eventListPath(f)).toBe('/su-kien')
  })
})

describe('filterEvents', () => {
  const at = (d) => ev(d, { start: `${d}T19:30:00+07:00` })
  const days = ['2026-12-30', '2026-12-31', '2027-01-02', '2027-01-03', '2027-01-04'].map(at)
  const wed = new Date('2026-12-30T10:00:00+07:00')

  test('theo ngày', () => {
    expect(slugs(days, { day: 'hom-nay' }, wed)).toEqual(['2026-12-30'])
    expect(slugs(days, { day: 'cuoi-tuan' }, wed)).toEqual(['2027-01-02', '2027-01-03'])
    expect(slugs(days, { day: 'thang-nay' }, wed)).toEqual(['2026-12-30', '2026-12-31'])
    expect(slugs(days, { day: 'tu-chon', from: '2027-01-03', to: '' }, wed)).toEqual(['2027-01-03', '2027-01-04'])
    expect(slugs(days, { day: 'tu-chon', from: '2027-01-02', to: '2026-12-31' }, wed)).toEqual(['2026-12-31', '2027-01-02']) // chọn ngược
  })

  test('Chủ nhật vẫn là "cuối tuần này"; rạng sáng tính theo giờ Việt Nam', () => {
    expect(slugs(days, { day: 'cuoi-tuan' }, new Date('2027-01-03T12:00:00+07:00'))).toEqual(['2027-01-02', '2027-01-03'])
    expect(slugs(days, { day: 'hom-nay' }, new Date('2026-12-31T00:30:00+07:00'))).toEqual(['2026-12-31'])
  })

  test('theo giá: đúng mốc thuộc khoảng trên', () => {
    const list = [ev('a', { minPrice: 199_000 }), ev('b', { minPrice: 200_000 }), ev('c', { minPrice: 1_000_000 })]
    expect(slugs(list, { price: 'duoi-200' })).toEqual(['a'])
    expect(slugs(list, { price: '200-500' })).toEqual(['b'])
    expect(slugs(list, { price: 'tu-1000' })).toEqual(['c'])
  })

  test('kết hợp thành phố và trạng thái', () => {
    const list = [ev('a'), ev('b', { city: 'Huế' }), ev('c', { saleState: 'low' }), ev('d', { saleState: 'ended' })]
    expect(slugs(list, { city: 'Hà Nội', status: 'dang-ban' })).toEqual(['a', 'c'])
  })
})

describe('sortEvents', () => {
  const on = (slug, d, minPrice, saleState = 'on-sale') => ev(slug, { start: `${d}T19:30:00+07:00`, minPrice, saleState })
  const list = [on('cu', '2026-11-01', 100, 'ended'), on('vua-dien', '2026-12-01', 900, 'ended'), on('gan', '2027-01-05', 500), on('xa', '2027-02-01', 200)]
  const order = (sort) => sortEvents(list, sort).map((e) => e.slug)

  test('sự kiện đã diễn ra luôn nằm cuối, danh sách gốc giữ nguyên', () => {
    expect(order()).toEqual(['gan', 'xa', 'vua-dien', 'cu'])
    expect(order('muon-nhat')).toEqual(['xa', 'gan', 'vua-dien', 'cu'])
    expect(order('gia-tang')).toEqual(['xa', 'gan', 'cu', 'vua-dien'])
    expect(order('gia-giam')).toEqual(['gan', 'xa', 'vua-dien', 'cu'])
    expect(list[0].slug).toBe('cu')
  })
})
