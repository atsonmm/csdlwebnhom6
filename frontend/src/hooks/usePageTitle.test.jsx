import { renderHook } from '@testing-library/react'
import { expect, test } from 'vitest'
import { usePageTitle } from './usePageTitle'

test('đặt tên tab theo trang, đang tải thì giữ nguyên, rời trang thì trả về tên chung', () => {
  document.title = 'Tên cũ'
  const { rerender, unmount } = renderHook(({ title }) => usePageTitle(title), { initialProps: { title: undefined } })
  expect(document.title).toBe('Tên cũ')
  rerender({ title: 'Vé của tôi' })
  expect(document.title).toBe('Vé của tôi · TicketNow')
  unmount()
  expect(document.title).toBe('TicketNow — Vé concert, sân khấu & sự kiện')
})
