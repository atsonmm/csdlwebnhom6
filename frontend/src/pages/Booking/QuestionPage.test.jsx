import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import { QUESTIONS, USER, makeHold } from './checkoutFixtures'
import AppRoutes from '@/routes/AppRoutes'
import QuestionPage from './QuestionPage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

let saved = null
let released = 0

function serve(hold = makeHold(), questions = QUESTIONS) {
  api.mockImplementation(fakeApi({
    '/auth/me': { user: USER },
    '/orders': { orders: [] },
    '/orders/TNHOLD0001/hold': (path, opts) => {
      if (opts.method === 'DELETE') {
        released += 1
        return {}
      }
      return { hold }
    },
    '/orders/TNHOLD0001/answers': (path, opts) => {
      saved = opts.body
      return { hold: { ...hold, buyer: opts.body.buyer, answers: opts.body.answers } }
    },
    '/events/ev-1/questions': { questions },
  }))
}

const open = () => renderPage(<QuestionPage />, {
  path: '/dat-ve/:orderId/cau-hoi',
  route: '/dat-ve/TNHOLD0001/cau-hoi',
  also: [['/dat-ve/:orderId/thanh-toan', <div>TRANG THANH TOAN</div>], ['/su-kien/:slug/dat-ve', <div>TRANG CHON VE</div>]],
})

beforeEach(() => {
  api.mockReset()
  saved = null
  released = 0
  window.sessionStorage.clear()
})

test('shows the event, a running timer, the ticket summary and every question of the organizer', async () => {
  serve()
  open()
  expect(await screen.findByRole('heading', { name: 'Kịch: Hẹn Anh Ở Bến Sông' })).toBeInTheDocument()
  expect(screen.getByRole('timer', { name: 'Thời gian còn lại' }).textContent).toMatch(/^1[34]:\d\d$/)
  expect(screen.getByText('Vé thường')).toBeInTheDocument()
  expect(await screen.findByRole('radio', { name: 'Bạn bè' })).toBeInTheDocument()
  expect(screen.queryByText('Đồng ý điều khoản?')).toBeNull() // hỏi một lần ở bước Thanh toán
  expect(screen.getByLabelText('Ghi chú cho ban tổ chức')).toBeInTheDocument()
  expect(screen.getByLabelText('Email nhận vé')).toHaveValue(USER.email) // điền sẵn từ tài khoản
})

test('Continue stays disabled until every required question is answered, then saves and goes to payment', async () => {
  serve()
  open()
  const next = await screen.findByRole('button', { name: 'Tiếp tục' })
  await screen.findByRole('radio', { name: 'Bạn bè' })
  expect(next).toBeDisabled() // còn thiếu câu "Bạn đi cùng ai?"
  expect(screen.getByText(/^Còn thiếu:.*Bạn đi cùng ai/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('radio', { name: 'Bạn bè' }))
  await userEvent.type(screen.getByLabelText('Ghi chú cho ban tổ chức'), 'Gần cửa')
  expect(next).toBeEnabled()
  expect(screen.queryByText(/^Còn thiếu/)).toBeNull()
  await userEvent.click(next)
  expect(await screen.findByText('TRANG THANH TOAN')).toBeInTheDocument()
  expect(saved).toEqual({
    buyer: { name: USER.name, email: USER.email, phone: USER.phone },
    answers: { terms: 'true', who: 'Bạn bè', note: 'Gần cửa' },
  })
})

test('reload keeps the saved answers and buyer', async () => {
  serve(makeHold({ buyer: { name: 'Người Nhận', email: 'nhan@x.vn', phone: '0987654321' }, answers: { terms: 'true', who: 'Một mình' } }))
  open()
  expect(await screen.findByRole('radio', { name: 'Một mình' })).toBeChecked()
  expect(screen.getByLabelText('Email nhận vé')).toHaveValue('nhan@x.vn')
  expect(screen.getByRole('button', { name: 'Tiếp tục' })).toBeEnabled()
})

test('a bad phone number blocks Continue and shows the reason', async () => {
  serve(makeHold({ answers: { terms: 'true', who: 'Bạn bè' } }))
  open()
  const phone = await screen.findByLabelText('Số điện thoại')
  await userEvent.clear(phone)
  await userEvent.type(phone, '123')
  expect(screen.getByRole('button', { name: 'Tiếp tục' })).toBeDisabled()
  expect(screen.getByText('Số điện thoại không hợp lệ')).toBeInTheDocument()
})

test('no way back to the ticket picker from here: no "Chọn lại vé"; leaving at all (browser Back) asks "Hủy đơn hàng?" first', async () => {
  serve()
  open()
  await screen.findByRole('heading', { name: 'Kịch: Hẹn Anh Ở Bến Sông' })
  expect(screen.queryByRole('button', { name: 'Chọn lại vé' })).toBeNull()
  act(() => {
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  expect(await screen.findByRole('dialog', { name: 'Hủy đơn hàng?' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ở lại' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(released).toBe(0)
  act(() => {
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await userEvent.click(await screen.findByRole('button', { name: 'Hủy đơn' }))
  expect(await screen.findByText('TRANG CHON VE')).toBeInTheDocument()
  expect(released).toBe(1)
})

test('a failed save shows the server message and stays on the page', async () => {
  serve(makeHold({ answers: { terms: 'true', who: 'Bạn bè' } }))
  const base = api.getMockImplementation()
  api.mockImplementation((path, opts = {}) => (path.endsWith('/answers')
    ? Promise.reject(Object.assign(new Error('Lưu câu trả lời thất bại'), { status: 400 }))
    : base(path, opts)))
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Tiếp tục' }))
  expect(await screen.findByText('Lưu câu trả lời thất bại')).toBeInTheDocument()
  expect(screen.queryByText('TRANG THANH TOAN')).toBeNull()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Tiếp tục' })).toBeEnabled()) // không kẹt ở "Đang lưu…"
})

const MULTI = { id: 'sothich', kind: 'multi', label: 'Bạn thích thể loại nào?', help: 'Chọn một hoặc nhiều', required: true, options: ['Nhạc', 'Kịch', 'Hài'] }

test('a "pick several" question shows its options as checkboxes; Continue needs at least one when required; saves an ARRAY in option order', async () => {
  serve(makeHold({ answers: { terms: 'true', who: 'Bạn bè' } }), [...QUESTIONS, MULTI])
  open()
  const next = await screen.findByRole('button', { name: 'Tiếp tục' })
  const group = await screen.findByRole('group', { name: /Bạn thích thể loại nào\?/ })
  expect(next).toBeDisabled() // chưa chọn lựa chọn nào
  await userEvent.click(within(group).getByRole('checkbox', { name: 'Hài' }))
  await userEvent.click(within(group).getByRole('checkbox', { name: 'Nhạc' }))
  expect(next).toBeEnabled()
  expect(screen.queryByText(/^Còn thiếu/)).toBeNull()
  await userEvent.click(next)
  expect(await screen.findByText('TRANG THANH TOAN')).toBeInTheDocument()
  expect(saved.answers.sothich).toEqual(['Nhạc', 'Hài'])
})

test('reload keeps the saved picks of a "pick several" question; un-ticking all makes it unanswered again', async () => {
  serve(makeHold({ answers: { terms: 'true', who: 'Bạn bè', sothich: ['Kịch'] } }), [...QUESTIONS, MULTI])
  open()
  const group = await screen.findByRole('group', { name: /Bạn thích thể loại nào\?/ })
  expect(within(group).getByRole('checkbox', { name: 'Kịch' })).toBeChecked()
  expect(within(group).getByRole('checkbox', { name: 'Nhạc' })).not.toBeChecked()
  expect(screen.getByRole('button', { name: 'Tiếp tục' })).toBeEnabled()
  await userEvent.click(within(group).getByRole('checkbox', { name: 'Kịch' }))
  expect(screen.getByRole('button', { name: 'Tiếp tục' })).toBeDisabled()
})

test('focused checkout: event banner with timer, and none of the site chrome (search, categories, menu, footer)', async () => {
  serve()
  renderPage(<AppRoutes />, { path: '*', route: '/dat-ve/TNHOLD0001/cau-hoi' })
  const timer = await screen.findByRole('timer', { name: 'Thời gian còn lại' })
  // banner sự kiện chứa đồng hồ đếm lùi (hai ô phút : giây)
  const bar = timer.closest('section')
  expect(bar).not.toBeNull()
  // tên sự kiện, giờ - ngày và địa điểm nằm ngay trên banner, cạnh đồng hồ
  expect(within(bar).getByRole('heading', { name: 'Kịch: Hẹn Anh Ở Bến Sông' })).toBeInTheDocument()
  expect(bar).toHaveTextContent(makeHold().venue)
  // không có phần của trang công khai
  expect(screen.queryByRole('navigation', { name: 'Danh mục sự kiện' })).toBeNull()
  expect(screen.queryByRole('navigation', { name: 'Điều hướng chính' })).toBeNull()
  expect(screen.queryByRole('contentinfo')).toBeNull() // <footer>
  expect(screen.queryByPlaceholderText(/Hôm nay muốn nghe/)).toBeNull() // ô tìm kiếm
  // logo bấm được, về trang chủ (đang giữ vé nên useLeaveGuard sẽ hỏi "Hủy đơn hàng?"); vẫn có đổi ngôn ngữ và nhãn bảo mật
  expect(screen.getByRole('link', { name: /TicketNow — Trang chủ/ })).toHaveAttribute('href', '/')
  expect(screen.getByRole('button', { name: /Ngôn ngữ/ })).toBeInTheDocument()
  expect(screen.getByText('Thanh toán bảo mật')).toBeInTheDocument()
  // giữ phần tài khoản: nút có tên người dùng, mở menu có "Vé của tôi" và "Đăng xuất"
  const account = await screen.findByRole('button', { name: /Khách A/ })
  await userEvent.click(account)
  expect(screen.getByRole('menuitem', { name: /Vé của tôi/ })).toBeInTheDocument()
  expect(screen.getByRole('menuitem', { name: /Đăng xuất/ })).toBeInTheDocument()
})
test('resale order: only the recipient details, no organizer questions are fetched', async () => {
  serve(makeHold({ kind: 'resale', resale: { listingId: 'RSL000000001', price: 150000, originalPrice: 200000, discountPct: 25 } }))
  open()
  expect(await screen.findByRole('heading', { name: 'Thông tin người nhận vé' })).toBeInTheDocument()
  expect(screen.getByText('Vé bán lại từ người dùng, không phải từ BTC')).toBeInTheDocument()
  expect(screen.queryByText('Đồng ý điều khoản?')).toBeNull()
  expect(api.mock.calls.some(([path]) => path.endsWith('/questions'))).toBe(false)
})

test('an event with only the built-in terms question asks just for the recipient and still saves', async () => {
  serve(makeHold(), [QUESTIONS[0]])
  open()
  expect(await screen.findByRole('heading', { name: 'Thông tin người nhận vé' })).toBeInTheDocument()
  expect(screen.queryByRole('checkbox')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  expect(await screen.findByText('TRANG THANH TOAN')).toBeInTheDocument()
  expect(saved.answers).toEqual({ terms: 'true' })
})
