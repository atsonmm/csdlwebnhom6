import { expect, test } from 'vitest'
import { fixture } from '@/test/fixtures'
import {
  fullRows,
  toCatalogCard,
  toEventCard,
  toHeroBanner,
  toScheduleItem,
  toTicketCard,
  toTrendingCard,
} from './cards'

const S = fixture('home').sections

test('fullRows cuts to whole rows, keeps a short first row, respects max', () => {
  const list = (n) => Array.from({ length: n }, (_, i) => i)
  expect([0, 3, 4, 5, 8, 13].map((n) => fullRows(list(n), 4).length)).toEqual([0, 3, 4, 4, 8, 12])
  expect(fullRows(list(13), 4, 8)).toHaveLength(8)
})

test('toHeroBanner — Concert Đêm 4 (Chủ nhật 15/11, 19:00)', () => {
  const h = toHeroBanner(S.hero[0])
  expect(h).toMatchObject({
    slug: 'concert-dem-4-hen-giua-tinh-ha', no: '0001', status: 'ĐANG MỞ BÁN', title: 'Concert Đêm 4: Hẹn Giữa Tinh Hà',
    venue: 'Trung tâm Triển lãm [ĐỊA ĐIỂM] · Hà Nội', weekday: 'CHỦ NHẬT', day: '15', month: 'TH 11', time: '19:00',
  })
})

test('toHeroBanner — coming event shows SẮP MỞ BÁN', () => {
  expect(toHeroBanner({ ...S.hero[0], status: 'coming' }).status).toBe('SẮP MỞ BÁN')
})

test('toEventCard — featured upcoming / new', () => {
  const up = toEventCard(S['featured-upcoming'][0], 'featured-upcoming')
  expect(up).toMatchObject({ slug: 'dem-nhac-muoi-nam-nhin-lai', status: 'SẮP MỞ BÁN', date: '02.01.2027', time: '19:30',
                             venue: 'Nhà hát [ĐỊA ĐIỂM], TP.HCM' })
  expect(toEventCard(S['featured-new'][0], 'featured-new')).toMatchObject({ status: 'MỚI MỞ BÁN', date: '22.11.2026', time: '19:00' })
})

test('toTrendingCard keeps rank & color from meta', () => {
  expect(toTrendingCard(S.trending[0])).toMatchObject({ slug: 'concert-anh-em-vuot-nui', rank: 1, num: 'text-mustard', date: '05.12' })
})

test('toScheduleItem — weekend uses weekday code, month uses dd.mm; price in thousands', () => {
  const w = toScheduleItem(S['schedule-weekend'][0], 'weekend')
  expect(w).toMatchObject({ slug: 'trien-lam-di-san-phat-giao', day: 'T7', time: '09:00', venue: 'Bảo tàng [ĐỊA ĐIỂM]', price: 150 })
  expect(toScheduleItem(S['schedule-month'][0], 'month')).toMatchObject({ day: '14.11', time: '19:30', price: 1200 })
})

test('toCatalogCard / toTicketCard — "dd Th m", price in thousands, cityId from meta', () => {
  const c = S.catalog[0]
  expect(toCatalogCard(c)).toMatchObject({ slug: 'birthday-show-bach-khanh', city: 'Hà Nội', cityId: 'hn', date: '21 Th 11', price: 850, category: 'nhac-song' })
  expect(toTicketCard(c)).toMatchObject({ slug: c.slug, date: '21 Th 11', price: 850 })
})


test('wide cards and the hero use the banner; portrait cards use the poster', () => {
  const c = { ...S.hero[0], posterUrl: '/doc.jpg', bannerUrl: '/ngang.jpg' }
  expect([toHeroBanner(c).wide, toTrendingCard(c).wide, toTicketCard(c).wide]).toEqual(['/ngang.jpg', '/ngang.jpg', '/ngang.jpg'])
  expect([toEventCard(c, 'featured-new').poster, toTicketCard(c).poster]).toEqual(['/doc.jpg', '/doc.jpg'])
  expect(toTrendingCard({ ...c, bannerUrl: null }).wide).toBe('/doc.jpg') // chưa có ảnh ngang thì dùng tạm ảnh dọc
})
