import { describe, expect, test } from 'vitest'
import { fixture } from '@/test/fixtures'
import {
  LAYOUT_LABEL,
  bookingPath,
  eventPath,
  formatEventDate,
  formatShortDate,
  formatShow,
  priceGroups,
  reviveEvent,
  slugPath,
  slugify,
} from './eventFormat'

describe('reviveEvent', () => {
  test('ISO strings → Date (same instant), other fields untouched', () => {
    const api = fixture('event-zones')
    const ev = reviveEvent(api)
    expect(ev.start).toBeInstanceOf(Date)
    expect(ev.start.getTime()).toBe(Date.parse(api.start))
    expect(ev.shows[0].start).toBeInstanceOf(Date)
    expect(ev.shows[0].start.getTime()).toBe(Date.parse(api.shows[0].start))
    expect(ev.title).toBe(api.title)
    expect(ev.tiers).toEqual(api.tiers)
  })

  test('saleOpensAt null stays null; set → Date', () => {
    expect(reviveEvent(fixture('event-zones')).saleOpensAt).toBeNull()
    const coming = { ...fixture('event-zones'), status: 'coming', saleOpensAt: '2026-11-20T10:00:00+07:00' }
    expect(reviveEvent(coming).saleOpensAt.getTime()).toBe(Date.parse('2026-11-20T10:00:00+07:00'))
  })

  test('related cards become TicketCard props with slug', () => {
    const ev = reviveEvent(fixture('event-zones'))
    expect(ev.related.length).toBeGreaterThan(0)
    expect(ev.related[0]).toMatchObject({ slug: fixture('event-zones').related[0].slug })
    expect(ev.related[0].date).toMatch(/^\d{2} Th \d{1,2}$/)
  })
})

test('slugPath uses the API slug as-is (organizer events may have -2 suffix)', () => {
  expect(slugPath('dem-nhac-2')).toBe('/su-kien/dem-nhac-2')
})

test('legacy helpers keep their output', () => {
  expect(slugify('Đêm Nhạc  Đà Lạt!')).toBe('dem-nhac-da-lat')
  expect(eventPath('Đêm Nhạc')).toBe('/su-kien/dem-nhac')
  expect(bookingPath('abc', '20261115-1900')).toBe('/su-kien/abc/dat-ve?suat=20261115-1900')
  const d = new Date('2026-11-15T19:00:00+07:00')
  expect(formatEventDate(d)).toBe('Chủ nhật, 15 tháng 11, 2026')
  expect(formatShortDate(d)).toBe('15.11.2026')
  expect(formatShow({ startTime: '19:00', endTime: '23:00', start: d })).toBe('19:00 – 23:00, Chủ nhật, 15 tháng 11, 2026')
  expect(LAYOUT_LABEL.seats).toBe('Chọn ghế trên sơ đồ')
})

test('priceGroups groups zone tiers by group, highest price first', () => {
  const groups = priceGroups(fixture('event-zones').tiers)
  expect(groups.length).toBeLessThan(fixture('event-zones').tiers.length)
  expect(groups.map((g) => g.price)).toEqual([...groups.map((g) => g.price)].sort((a, b) => b - a))
})
