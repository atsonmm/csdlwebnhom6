import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'
import EventPreview from './EventPreview'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const SUMMARY = { id: 44, phase: 'pending', sold: 0, capacity: 100, revenue: 0, title: 'Hồ sơ chờ duyệt' }
const REVIEW = {
  checklist: [
    { key: 'media', label: 'Poster & banner', status: 'fail', note: 'Thiếu banner' },
    { key: 'description', label: 'Mô tả sự kiện', status: 'warn', note: '150 ký tự (nên ≥ 300)' },
    { key: 'pricing', label: 'Giá vé', status: 'pass', note: '2 hạng vé, đều có giá' },
    { key: 'duplicate', label: 'Trùng sự kiện khác', status: 'fail', note: 'Trùng 1 sự kiện' },
  ],
  organizerStats: { events: 4, approved: 3, rejections: 2, ticketsSold: 1200, joinedAt: '2026-10-01T10:00:00+07:00', locked: false, lockedReason: null },
  duplicateEvents: [{ id: 9, title: 'Show Trùng', status: 'approved' }],
  previousRejection: { reason: 'Thiếu ảnh bìa', at: '2026-11-20T09:00:00+07:00' },
  detail: {
    posterUrl: '/p.jpg', bannerUrl: null, isOnline: false, layout: 'list', venue: 'Nhà hát Lớn', address: '1 Tràng Tiền', city: 'Hà Nội', category: 'nhac-song',
    description: ['Mô tả ngắn'], notes: [], terms: '', saleStart: null, saleEnd: null,
    shows: [{ id: '20261213-1930', startsAt: '2026-12-13T19:30:00+07:00', endTime: '22:00' }],
    tiers: [{ id: 've-1', name: 'VIP', price: 1200000, capacity: 80, maxPerOrder: 6, perks: 'Hàng đầu' }, { id: 've-0', name: 'Vé tặng', price: 0, capacity: 5, maxPerOrder: 2, perks: '' }],
    map: null, questions: [{ id: 'q1', kind: 'consent', label: 'Đồng ý điều khoản', required: true, options: null }],
  },
}
const ORG = { orgName: 'Công ty Fixture', code: 'ORG-00007', email: 'f@x.vn', phone: '0912000999' }

beforeEach(() => {
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/admin/events/44': { event: { ...fixture('event-zones'), related: [] }, summary: SUMMARY, organizer: ORG, review: REVIEW },
    '/admin/events/45': () => {
      const err = new Error('Sự kiện chưa có suất diễn nào để xem trước')
      err.status = 409
      throw err
    },
    '/maps/arena': fixture('map-zones'),
  }))
})

test('renders the public event page inside a preview banner, with the map read-only', async () => {
  renderPage(<EventPreview eventId={44} onClose={() => {}} onReview={vi.fn()} onCancel={vi.fn()} />)
  expect(screen.getByText('Xem trước — chưa công khai')).toBeInTheDocument()
  expect((await screen.findByText('Công ty Fixture')).closest('section')).toHaveTextContent('ORG-00007 · f@x.vn')
  await userEvent.click(screen.getByRole('tab', { name: 'Xem như khán giả' }))
  expect(screen.getAllByText(fixture('event-zones').title).length).toBeGreaterThan(0)
  expect(await screen.findByText(/Xem trước · /)).toBeInTheDocument() // sơ đồ
})

const mockWith = (review) => api.mockImplementation(fakeApi({
  '/auth/me': { user: null }, '/orders': { orders: [] },
  '/admin/events/44': { event: { ...fixture('event-zones'), related: [] }, summary: SUMMARY, organizer: ORG, review },
}))

test('approve with failing checks asks for confirmation listing the failures, then calls onReview', async () => {
  const onReview = vi.fn().mockResolvedValue(true)
  const onClose = vi.fn()
  renderPage(<EventPreview eventId={44} onClose={onClose} onReview={onReview} onCancel={vi.fn()} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Đóng dấu duyệt' }))
  expect(onReview).not.toHaveBeenCalled()
  const dlg = screen.getByRole('dialog', { name: 'Xác nhận duyệt dù còn mục lỗi' })
  expect(dlg).toHaveTextContent('Còn 2 mục chưa đạt')
  expect(dlg).toHaveTextContent('Thiếu banner')
  await userEvent.click(within(dlg).getByRole('button', { name: 'Vẫn duyệt' }))
  expect(onReview).toHaveBeenCalledWith('approve', '')
  expect(onClose).toHaveBeenCalled()
})

test('approve goes straight through when nothing fails', async () => {
  mockWith({ ...REVIEW, checklist: REVIEW.checklist.filter((i) => i.status !== 'fail'), duplicateEvents: [] })
  const onReview = vi.fn().mockResolvedValue(true)
  renderPage(<EventPreview eventId={44} onClose={vi.fn()} onReview={onReview} onCancel={vi.fn()} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Đóng dấu duyệt' }))
  expect(onReview).toHaveBeenCalledWith('approve', '')
})

test('locked organizer disables approve; previous rejection + checklist + duplicate link are shown', async () => {
  mockWith({ ...REVIEW, organizerStats: { ...REVIEW.organizerStats, locked: true, lockedReason: 'Gian lận' } })
  renderPage(<EventPreview eventId={44} onClose={vi.fn()} onReview={vi.fn()} onCancel={vi.fn()} />)
  expect(await screen.findByRole('button', { name: 'Đóng dấu duyệt' })).toBeDisabled()
  expect(screen.getByText(/Tài khoản Ban tổ chức đang bị khoá: Gian lận/)).toBeInTheDocument()
  expect(screen.getByRole('note')).toHaveTextContent('Thiếu ảnh bìa')
  const list = screen.getByRole('region', { name: 'Bảng kiểm tra tự động' })
  expect(within(list).getAllByRole('img').map((i) => i.getAttribute('aria-label'))).toEqual(['Không đạt', 'Cần lưu ý', 'Đạt', 'Không đạt'])
  const link = within(list).getByRole('link', { name: /Show Trùng/ })
  expect(link).toHaveAttribute('href', '/quan-tri?xem=9')
  expect(link).toHaveAttribute('target', '_blank')
})

test('reject dialog pre-ticks the failing checks, joins reasons with the extra note', async () => {
  const onReview = vi.fn().mockResolvedValue(true)
  renderPage(<EventPreview eventId={44} onClose={vi.fn()} onReview={onReview} onCancel={vi.fn()} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Trả lại' }))
  const dlg = screen.getByRole('dialog', { name: 'Trả lại hồ sơ' })
  expect(within(dlg).getByRole('checkbox', { name: /Thiếu poster hoặc banner/ })).toBeChecked()
  expect(within(dlg).getByRole('checkbox', { name: /Trùng với sự kiện/ })).toBeChecked()
  expect(within(dlg).getByRole('checkbox', { name: /Mô tả sự kiện còn sơ sài/ })).not.toBeChecked()
  await userEvent.type(within(dlg).getByRole('textbox', { name: 'Ghi chú thêm' }), 'Bổ sung ngay')
  await userEvent.click(within(dlg).getByRole('button', { name: 'Xác nhận trả lại' }))
  expect(onReview).toHaveBeenCalledWith('reject', 'Thiếu poster hoặc banner; Trùng với sự kiện đã có trên sàn; Bổ sung ngay')
})

test('detail tab lists tiers, totals and missing terms', async () => {
  renderPage(<EventPreview eventId={44} onClose={vi.fn()} onReview={vi.fn()} onCancel={vi.fn()} />)
  expect(await screen.findByText('Vé tặng')).toBeInTheDocument()
  expect(screen.getByText('Chưa có điều khoản')).toBeInTheDocument()
  expect(screen.getByText(/Tổng phát hành: 85 vé/)).toBeInTheDocument()
})

test('Gỡ sự kiện hands the summary to the parent', async () => {
  const onCancel = vi.fn()
  renderPage(<EventPreview eventId={44} onClose={() => {}} onReview={vi.fn()} onCancel={onCancel} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Gỡ sự kiện' }))
  expect(onCancel).toHaveBeenCalledWith(SUMMARY)
})

test('API error is shown instead of the page', async () => {
  renderPage(<EventPreview eventId={45} onClose={() => {}} onReview={vi.fn()} onCancel={vi.fn()} />)
  expect(await screen.findByText('Sự kiện chưa có suất diễn nào để xem trước')).toBeInTheDocument()
})
