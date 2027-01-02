import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { resetLocationsCache } from '@/hooks/useLocations'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import OrganizerDashboard from '../OrganizerDashboard'
import { emptyForm, stepOfError, validateStep } from './form'

vi.mock('@/services/api', () => ({ api: vi.fn(), upload: vi.fn() }))

const USER = { id: 5, name: 'Nguyễn Văn An', email: 'an@x.vn', phone: '0912345678', role: 'customer' }
const APP = {
  id: 7, code: 'HS-00007', status: 'pending', kind: 'company', orgName: 'Công ty ABC', taxCode: '0101234567', category: 'nhac-song',
  description: 'Chuyên tổ chức hoà nhạc và liveshow tại Hà Nội.', website: null, logoUrl: null, contactName: 'Nguyễn Văn An', contactTitle: null,
  phone: '0912345678', email: 'an@x.vn', provinceCode: 1, provinceName: 'Thành phố Hà Nội', address: '1 Tràng Tiền',
  payout: { bankName: 'BIDV', accountNumber: '1234567890', accountHolder: 'CONG TY ABC', branch: null },
  rejectReason: null, createdAt: '2026-12-30T10:00:00+07:00', decidedAt: null,
}
let application, role, sent, fail

function open() {
  return renderPage(<OrganizerDashboard />, { path: '/ban-to-chuc', route: '/ban-to-chuc' })
}

beforeEach(() => {
  application = null
  role = 'customer'
  sent = null
  fail = ''
  localStorage.clear()
  resetLocationsCache()
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': () => ({ user: { ...USER, role } }),
    '/orders': { orders: [] },
    '/organizer/application': (_p, { method, body } = {}) => {
      if (method !== 'PUT') return { application }
      sent = body
      if (fail) throw Object.assign(new Error(fail), { status: 409 })
      return { application: { ...application, ...body, editedAt: '2026-12-31T10:00:00+07:00' } }
    },
    '/locations/provinces': { provinces: [{ code: 1, name: 'Thành phố Hà Nội', shortName: 'Hà Nội' }] },
    '/organizer/register': (_p, { body }) => {
      sent = body
      if (fail) throw new Error(fail)
      return { application: APP }
    },
  }))
})

const next = () => userEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }))

async function fillOrg() {
  await userEvent.type(await screen.findByLabelText(/Tên doanh nghiệp/), 'Công ty ABC')
  await userEvent.type(screen.getByLabelText(/Mã số thuế/), '0101234567')
  await userEvent.selectOptions(screen.getByLabelText(/Lĩnh vực/), 'nhac-song')
  await userEvent.type(screen.getByLabelText(/Giới thiệu đơn vị/), APP.description)
}

async function fillAll() {
  await fillOrg()
  await next()
  await screen.findByRole('option', { name: 'Thành phố Hà Nội' })
  await userEvent.selectOptions(screen.getByLabelText(/Tỉnh/), '1')
  await userEvent.type(screen.getByLabelText(/Địa chỉ trụ sở/), '1 Tràng Tiền')
  await next()
  await userEvent.selectOptions(screen.getByLabelText(/^\* Ngân hàng/), 'BIDV')
  await userEvent.type(screen.getByLabelText(/Số tài khoản/), '1234 567890')
  await userEvent.type(screen.getByLabelText(/Chủ tài khoản/), 'CONG TY ABC')
  await next()
}

test('an incomplete step stays put and names each missing field', async () => {
  open()
  await screen.findByLabelText(/Tên doanh nghiệp/)
  await next()
  expect(screen.getByText('Nhập tên đơn vị, từ 2 đến 80 ký tự')).toBeInTheDocument()
  expect(screen.getByText(/Mã số thuế gồm 10 chữ số/)).toBeInTheDocument()
  expect(screen.queryByLabelText(/Số điện thoại/)).toBeNull()
  await userEvent.click(screen.getByRole('radio', { name: /Cá nhân/ }))
  expect(screen.queryByLabelText(/Mã số thuế/)).toBeNull()
})

test('fill four steps, agree to the linked terms, submit → waiting screen', async () => {
  open()
  await fillAll()
  const send = screen.getByRole('button', { name: 'Gửi hồ sơ' })
  expect(send).toBeDisabled()
  expect(screen.getByRole('link', { name: /Điều khoản dành cho Ban tổ chức/ })).toHaveAttribute('href', '/dieu-khoan-ban-to-chuc')
  expect(screen.getByText('1 Tràng Tiền, Thành phố Hà Nội')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('checkbox'))
  await userEvent.click(send)
  expect(await screen.findByRole('heading', { name: 'Hồ sơ đang chờ duyệt' })).toBeInTheDocument()
  expect(sent).toMatchObject({ orgName: 'Công ty ABC', provinceCode: 1, acceptTerms: true, payout: { accountNumber: '1234567890' } })
})

test('half-filled application survives a reload', async () => {
  open()
  await fillOrg()
  await next()
  cleanup()
  open()
  expect(await screen.findByText(/Đã khôi phục/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /Đơn vị/ }))
  expect(screen.getByLabelText(/Tên doanh nghiệp/)).toHaveValue('Công ty ABC')
})

test('server error returns to the step holding the wrong field', async () => {
  fail = 'Số tài khoản chỉ gồm 6–20 chữ số'
  open()
  await fillAll()
  await userEvent.click(screen.getByRole('checkbox'))
  await userEvent.click(screen.getByRole('button', { name: 'Gửi hồ sơ' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(fail)
  expect(screen.getByLabelText(/Số tài khoản/)).toBeInTheDocument()
})

test('rejected application shows the reason and is prefilled', async () => {
  application = { ...APP, status: 'rejected', rejectReason: 'Mã số thuế không khớp tên đơn vị' }
  open()
  expect(await screen.findByText(/Mã số thuế không khớp tên đơn vị/)).toBeInTheDocument()
  expect(screen.getByLabelText(/Tên doanh nghiệp/)).toHaveValue('Công ty ABC')
})

test('approval is picked up from the waiting screen', async () => {
  application = APP
  open()
  await screen.findByRole('heading', { name: 'Hồ sơ đang chờ duyệt' })
  application = { ...APP, status: 'approved' }
  role = 'organizer'
  await userEvent.click(screen.getByRole('button', { name: /Kiểm tra kết quả/ }))
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Hồ sơ đang chờ duyệt' })).toBeNull())
})

test('validation rules match the server; its errors map to steps', () => {
  const d = emptyForm(USER, APP)
  expect([0, 1, 2].map((i) => validateStep(i, d))).toEqual([{}, {}, {}])
  expect(validateStep(0, { ...d, website: 'javascript:alert(1)' })).toHaveProperty('website')
  expect(validateStep(1, { ...d, phone: '+84 912 345 678' })).toEqual({})
  expect(stepOfError('Email liên hệ không hợp lệ')).toBe(1)
  expect(stepOfError('Vui lòng nhập tên ngân hàng')).toBe(2)
  expect(stepOfError('Vui lòng chọn lĩnh vực tổ chức chính')).toBe(0)
})

test('a waiting application can be edited in place, starting from the chosen section', async () => {
  application = APP
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Chỉnh sửa hồ sơ' }))
  const name = screen.getByLabelText(/Tên doanh nghiệp/)
  expect(name).toHaveValue('Công ty ABC')
  await userEvent.clear(name)
  await userEvent.type(name, 'Công ty XYZ')
  await userEvent.click(screen.getByRole('button', { name: /Xác nhận/ }))
  await userEvent.click(screen.getByRole('checkbox'))
  await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  expect(sent).toMatchObject({ orgName: 'Công ty XYZ', taxCode: '0101234567', acceptTerms: true })
  expect(await screen.findByRole('heading', { name: 'Hồ sơ đang chờ duyệt' })).toBeInTheDocument()
  expect(screen.getByText('Công ty XYZ')).toBeInTheDocument()
  expect(screen.getByText(/Bạn đã sửa lần cuối/)).toBeInTheDocument()
})

test('edit can be cancelled, and a decision made meanwhile sends the user back', async () => {
  application = APP
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Chỉnh sửa hồ sơ' }))
  await userEvent.click(screen.getByRole('button', { name: 'Huỷ' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Chỉnh sửa hồ sơ' }))
  await userEvent.click(screen.getByRole('button', { name: /Xác nhận/ }))
  await userEvent.click(screen.getByRole('checkbox'))
  fail = 'Hồ sơ không còn chờ duyệt nên không sửa được nữa'
  application = { ...APP, status: 'rejected', rejectReason: 'Sai mã số thuế' }
  await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  expect(await screen.findByRole('heading', { name: 'Hồ sơ cần bổ sung' })).toBeInTheDocument()
})
