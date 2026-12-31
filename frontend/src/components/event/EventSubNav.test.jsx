import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import EventSubNav from './EventSubNav'

// Khu dừng cách mép trên = scroll-padding của trang + scroll-margin của khu (như styles/index.css và Panel)
const PADDING = 144
const MARGIN = 40
const TOPS = { 'gioi-thieu': 600, 've': 1400, 'ban-to-chuc': 2000 }

/** Cuộn tới y: jsdom không có bố cục nên tự đặt vị trí từng khu theo TOPS */
const scrollTo = (y) => act(() => {
  window.scrollY = y
  for (const [id, top] of Object.entries(TOPS)) document.getElementById(id).getBoundingClientRect = () => ({ top: top - y })
  window.dispatchEvent(new Event('scroll'))
})
const current = () => screen.queryAllByRole('button', { current: 'location' }).map((b) => b.textContent)

beforeEach(() => {
  const real = window.getComputedStyle
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, ...rest) =>
    el === document.documentElement ? { scrollPaddingTop: `${PADDING}px` } : el.tagName === 'SECTION' ? { scrollMarginTop: `${MARGIN}px` } : real(el, ...rest))
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(2600) // màn cao 768 → cuộn tối đa 1832
  render(
    <>
      <EventSubNav missing={{ 'dia-diem': true, 'dieu-khoan': true }} />
      {Object.keys(TOPS).map((id) => <section key={id} id={id} />)}
    </>,
  )
})
afterEach(() => {
  window.scrollY = 0
  vi.restoreAllMocks()
})

test('marks the section being read, in both directions, and none above the first', () => {
  scrollTo(0)
  expect(current()).toEqual([])
  scrollTo(TOPS['gioi-thieu'] - PADDING - MARGIN) // đúng chỗ dừng sau khi bấm mục
  expect(current()).toEqual(['Giới thiệu'])
  scrollTo(TOPS.ve - PADDING - MARGIN)
  expect(current()).toEqual(['Lịch diễn & giá vé'])
  scrollTo(700)
  expect(current()).toEqual(['Giới thiệu'])
})

test('bottom of the page marks the last section even if it cannot reach the top', () => {
  scrollTo(1800)
  expect(current()).toEqual(['Lịch diễn & giá vé'])
  scrollTo(1832)
  expect(current()).toEqual(['Ban tổ chức'])
})
