import { expect, test } from 'vitest'
import { STATUS as DASHBOARD_STATUS } from './dashboard'
import { ORDER_STATUS, STATUS, orderStatus } from './status'

test('order statuses match the database values', () => {
  expect(Object.keys(ORDER_STATUS)).toEqual(['pending', 'paid', 'refunded', 'cancelled', 'expired'])
  expect(orderStatus('pending')).toEqual({ label: 'Đang giữ chỗ', tone: 'amber' })
  expect(orderStatus('expired')).toEqual({ label: 'Hết hạn', tone: 'muted' })
  expect(orderStatus('paid')).toEqual({ label: 'Đã trả', tone: 'forest' })
  expect(orderStatus('refunded')).toEqual({ label: 'Đã hoàn', tone: 'tomato' })
  expect(orderStatus('cancelled')).toEqual({ label: 'Đã huỷ', tone: 'muted' })
})

test('unknown order status never falls back to "Đã trả"', () => {
  expect(orderStatus('refund')).toEqual({ label: 'refund', tone: 'muted' })
  expect(orderStatus(undefined).label).not.toBe('Đã trả')
})

test('event phases live here and are re-exported by dashboard.js', () => {
  expect(STATUS.closed).toMatchObject({ label: 'Đang diễn', tone: 'ink' })
  expect(DASHBOARD_STATUS).toBe(STATUS)
})
