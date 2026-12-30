import { useState } from 'react'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'
import ReportsView from './ReportsView'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const REPORT = fixture('org-reports')
const EVENTS = fixture('org-me').events
let response

beforeEach(() => {
  response = REPORT
  api.mockReset()
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/organizer/reports*': () => structuredClone(response) }))
})

const last = () => {
  const p = api.mock.calls.map(([x]) => x).filter((x) => x.startsWith('/organizer/reports')).at(-1)
  return new URLSearchParams(p.split('?')[1] || '')
}
const pad = (n) => String(n).padStart(2, '0')
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const daysAgo = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return iso(d)
}

test('defaults to the last 30 days by day; quick ranges send from/to', async () => {
  renderPage(<ReportsView events={EVENTS} />)
  await screen.findAllByText('Đêm Nhạc Sắp Mở Bán')
  expect(last().get('from')).toBe(daysAgo(29))
  expect(last().get('to')).toBe(daysAgo(0))
  expect(last().get('groupBy')).toBe('day')
  await userEvent.click(screen.getByRole('button', { name: '7 ngày' }))
  await waitFor(() => expect(last().get('from')).toBe(daysAgo(6)))
  await userEvent.click(screen.getByRole('button', { name: '90 ngày' }))
  await waitFor(() => expect(last().get('from')).toBe(daysAgo(89)))
  expect(screen.getByRole('button', { name: '90 ngày' })).toHaveAttribute('aria-pressed', 'true')
})

test('"Tuỳ chọn" shows date inputs that drive from/to', async () => {
  renderPage(<ReportsView events={EVENTS} />)
  await screen.findAllByText('Đêm Nhạc Đang Bán')
  expect(screen.queryByLabelText('Từ ngày')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Tuỳ chọn' }))
  const from = screen.getByLabelText('Từ ngày')
  fireEvent.change(from, { target: { value: '2026-10-01' } })
  await waitFor(() => expect(last().get('from')).toBe('2026-10-01'))
})

test('Ngày/Tuần/Tháng toggle sends groupBy; event select sends eventId', async () => {
  renderPage(<ReportsView events={EVENTS} />)
  await screen.findAllByText('Đêm Nhạc Đang Bán')
  await userEvent.click(screen.getByRole('tab', { name: 'Tháng' }))
  await waitFor(() => expect(last().get('groupBy')).toBe('month'))
  await userEvent.click(screen.getByRole('tab', { name: 'Tuần' }))
  await waitFor(() => expect(last().get('groupBy')).toBe('week'))
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sự kiện' }), String(EVENTS[0].id))
  await waitFor(() => expect(last().get('eventId')).toBe(String(EVENTS[0].id)))
})

test('four stat cards and full tables from the report', async () => {
  renderPage(<ReportsView events={EVENTS} />)
  const card = (name) => screen.getByText(name, { selector: 'p' }).parentElement
  await screen.findAllByText('Đêm Nhạc Đang Bán')
  expect(card('Doanh thu')).toHaveTextContent('2.350.000 ₫')
  expect(card('Phí sàn')).toHaveTextContent('117.500 ₫')
  expect(card('Thực nhận')).toHaveTextContent('2.232.500 ₫')
  expect(card('Vé bán')).toHaveTextContent('6')
  const events = screen.getByRole('table', { name: 'Theo sự kiện' })
  expect(within(events).getAllByRole('row')).toHaveLength(1 + REPORT.byEvent.length)
  expect(within(events).getByText('1.947.500 ₫')).toBeInTheDocument()
  const tiers = screen.getByRole('table', { name: 'Theo hạng vé' })
  expect(within(tiers).getAllByRole('row')).toHaveLength(1 + REPORT.byTier.length)
  expect(within(tiers).getByText('VIP')).toBeInTheDocument()
  expect(within(tiers).getByText('1/20')).toBeInTheDocument()
  expect(screen.getByText(/1 đơn đã hoàn · 600.000 ₫/)).toBeInTheDocument()
})

test('chart toggles between revenue and tickets', async () => {
  renderPage(<ReportsView events={EVENTS} />)
  expect(await screen.findByTitle('07/11: 850.000 ₫')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('tab', { name: 'Số vé' }))
  expect(screen.getByTitle('07/11: 1')).toBeInTheDocument()
})

test('no revenue in range → empty message', async () => {
  response = { ...REPORT, totals: { ...REPORT.totals, revenue: 0, fee: 0, net: 0, orders: 0, tickets: 0, gross: 0, discount: 0 },
               series: REPORT.series.map((s) => ({ ...s, revenue: 0, tickets: 0, orders: 0 })), byEvent: [], byTier: [] }
  renderPage(<ReportsView events={EVENTS} />)
  expect(await screen.findByText('Chưa có doanh thu trong khoảng này')).toBeInTheDocument()
})

test('admin sees the resale fee and the total fee; organizers do not', async () => {
  const totals = { ...REPORT.totals, fee: 100_000, resaleFee: 125_000 }
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/admin/*': { ...REPORT, totals, customers: [] } }))
  const { unmount } = renderPage(<ReportsView scope="admin" />)
  expect((await screen.findByText('Phí bán lại')).parentElement).toHaveTextContent(/125\.000/)
  await waitFor(() => expect(screen.getByText('Tổng phí sàn thu').parentElement).toHaveTextContent(/225\.000/))
  unmount()
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/organizer/reports*': REPORT }))
  renderPage(<ReportsView events={EVENTS} />)
  await screen.findAllByText('Đêm Nhạc Đang Bán')
  expect(screen.queryByText('Phí bán lại')).toBeNull()
})

/** Admin: một sự kiện nằm ở eventId trong địa chỉ của trang quản trị */
function AdminMoney() {
  const [focus, setFocus] = useState(null)
  return <ReportsView scope="admin" focusEvent={focus} onOpenEvent={setFocus} head={(row) => <button onClick={() => setFocus(null)}>Đang xem {row?.title}</button>} />
}
const oneEvent = (id) => ({ ...REPORT, totals: { ...REPORT.totals, revenue: 777_000 }, byEvent: REPORT.byEvent.filter((e) => e.eventId === id), byTier: REPORT.byTier.filter((r) => r.eventId === id) })

test('admin: event rows open that event with its ticket tiers; date range is kept both ways', async () => {
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/admin/reports*': (p) => (p.includes('eventId=42') ? oneEvent(42) : REPORT) }))
  renderPage(<AdminMoney />)
  const list = await screen.findByRole('table', { name: 'Theo sự kiện' })
  expect(screen.queryByRole('table', { name: 'Theo hạng vé' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: '90 ngày' }))
  await userEvent.click(within(list).getByRole('button', { name: 'Đêm Nhạc Đang Bán' }))
  const tiers = await screen.findByRole('table', { name: 'Theo hạng vé' })
  expect(within(tiers).queryByRole('columnheader', { name: 'Sự kiện' })).toBeNull()
  expect(screen.queryByRole('table', { name: 'Theo sự kiện' })).toBeNull()
  expect(screen.getByText('777.000 ₫')).toBeInTheDocument()
  const asked = new URLSearchParams(api.mock.calls.at(-1)[0].split('?')[1])
  expect([asked.get('eventId'), asked.get('from')]).toEqual(['42', daysAgo(89)])
  await userEvent.click(screen.getByRole('button', { name: 'Đang xem Đêm Nhạc Đang Bán' }))
  expect(await screen.findByRole('table', { name: 'Theo sự kiện' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '90 ngày' })).toHaveAttribute('aria-pressed', 'true')
})

test('admin: while an event is loading, the numbers of the whole platform are not shown under it', async () => {
  let answer
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] }, '/admin/reports*': (p) => (p.includes('eventId=42') ? new Promise((r) => (answer = r)) : REPORT) }))
  renderPage(<AdminMoney />)
  await userEvent.click(await screen.findByRole('button', { name: 'Đêm Nhạc Đang Bán' }))
  expect(screen.queryByText('2.350.000 ₫')).toBeNull()
  await act(async () => answer(oneEvent(42)))
  expect(await screen.findByText('777.000 ₫')).toBeInTheDocument()
})
