import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import ApplicationsView from './ApplicationsView'

vi.mock('@/services/api', () => ({ api: vi.fn(), upload: vi.fn() }))

const row = (id, name, extra = {}) => ({
  id, code: `HS-0000${id}`, status: 'pending', kind: 'company', orgName: name, taxCode: '0101234567', category: 'nhac-song', categoryLabel: 'Nhạc sống',
  description: 'Chuyên tổ chức hoà nhạc.', website: null, logoUrl: null, contactName: 'An', contactTitle: null, phone: '0912345678', email: 'an@x.vn',
  provinceCode: 1, provinceName: 'Thành phố Hà Nội', address: '1 Tràng Tiền',
  payout: { bankName: 'BIDV', accountNumber: '1234567890', accountHolder: 'CONG TY', branch: null }, rejectReason: null,
  createdAt: '2026-12-30T10:00:00+07:00', decidedAt: null, editedAt: null, version: 'v1', account: { id: id, name: 'An', email: 'an@x.vn', phone: null, createdAt: '2026-12-01T10:00:00+07:00' },
  attempts: 1, warnings: [], checks: [{ ok: true, text: 'Tên đơn vị chưa ai dùng' }, ...(extra.warnings || []).map((text) => ({ ok: false, text }))],
  history: [{ id, code: `HS-0000${id}`, status: 'pending', createdAt: '2026-12-30T10:00:00+07:00', decidedAt: null, decidedBy: null, rejectReason: null }], ...extra,
})
let rows, decided
const changed = vi.fn()

beforeEach(() => {
  rows = [row(1, 'Công ty Một', { warnings: ['Tên chủ tài khoản khác tên người đại diện'] }), row(2, 'Công ty Hai')]
  decided = []
  changed.mockReset()
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/admin/organizer-applications?*': (p) => ({ pending: rows.length, applications: p.includes('status=pending') ? rows : [] }),
    '/admin/organizer-applications/*': (p, { body }) => {
      decided.push([p, body])
      rows = rows.filter((r) => !p.includes(`/${r.id}/`))
      return { ok: true }
    },
  }))
  renderPage(<ApplicationsView onChanged={changed} />)
})

test('open an application, see its warnings, approve it', async () => {
  await userEvent.click(await screen.findByRole('button', { name: /Công ty Một/ }))
  expect(screen.getByText('Tên chủ tài khoản khác tên người đại diện')).toBeInTheDocument()
  expect(screen.getByText('Tên đơn vị chưa ai dùng')).toBeInTheDocument() // điểm đạt cũng hiện
  expect(screen.getAllByText('Không khai').length).toBe(3) // chức vụ, chi nhánh, website
  await userEvent.click(screen.getByRole('button', { name: 'Duyệt hồ sơ' }))
  expect(decided).toEqual([]) // còn một bước xác nhận
  await userEvent.click(screen.getByRole('button', { name: 'Xác nhận duyệt' }))
  await waitFor(() => expect(screen.queryByText('Công ty Một')).toBeNull())
  expect(decided).toEqual([['/admin/organizer-applications/1/decide', { decision: 'approve', reason: '', version: 'v1' }]])
  expect(changed).toHaveBeenCalledOnce()
})

test('logo opens large and closes again', async () => {
  rows = [row(3, 'Công ty Ba', { logoUrl: '/api/uploads/x.png' })]
  await userEvent.click(screen.getByRole('tab', { name: 'Đã duyệt' }))
  await userEvent.click(screen.getByRole('tab', { name: /Chờ duyệt/ }))
  await userEvent.click(await screen.findByRole('button', { name: 'Phóng to ảnh logo' })) // một hồ sơ → tự mở sẵn
  const viewer = screen.getByRole('dialog', { name: /Công ty Ba/ })
  expect(viewer.querySelector('img')).toHaveAttribute('src', '/api/uploads/x.png')
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('returning an application needs a reason', async () => {
  await userEvent.click(await screen.findByRole('button', { name: /Công ty Hai/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Trả lại…' }))
  expect(screen.getByRole('button', { name: 'Xác nhận trả lại' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Mã số thuế không khớp tên đơn vị' }))
  await userEvent.click(screen.getByRole('button', { name: 'Xác nhận trả lại' }))
  await waitFor(() => expect(decided[0]?.[1]).toEqual({ decision: 'reject', reason: 'Mã số thuế không khớp tên đơn vị', version: 'v1' }))
})

test('empty states differ by status', async () => {
  await screen.findByRole('button', { name: /Công ty Một/ })
  await userEvent.click(screen.getByRole('tab', { name: 'Đã duyệt' }))
  expect(await screen.findByText('Chưa duyệt hồ sơ nào.')).toBeInTheDocument()
})
