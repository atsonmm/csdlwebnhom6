import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'
import { DEFAULT_TERMS } from '@/pages/Organizer/create/questions'
import { USER, makeHold } from './checkoutFixtures'
import PaymentPage from './PaymentPage'
import QrPayPage from './QrPayPage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

let confirmed = null
let released = 0
const BUYER = { name: 'Khách A', email: 'a@x.vn', phone: '0912345678' }
const PAID = {
  id: 'TNHOLD0001', status: 'paid', slug: 'ev-1', title: 'Kịch', showId: 's1', start: '2026-11-22T16:00:00+07:00',
  startTime: '16:00', endTime: '18:00', venue: 'Nhà hát', address: '', items: [], buyer: BUYER, method: 'qr',
  subtotal: 720000, discount: 0, total: 720000, createdAt: '2026-11-11T10:00:00+07:00',
  tickets: [{ code: 'AAAA-BBBB', name: 'Vé thường', price: 360000, seat: null }],
}

function serve({ confirm, eventTerms = null, termsQuestion = DEFAULT_TERMS, hold = makeHold({ buyer: BUYER, answers: { terms: 'true' } }), coupons = [] } = {}) {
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
    '/orders/TNHOLD0001/confirm': (path, opts) => {
      confirmed = opts.body
      return confirm ? confirm() : { order: PAID }
    },
    '/events/ev-1': { terms: eventTerms },
    '/events/ev-1/questions': { questions: [termsQuestion] },
    '/coupons': { coupons },
    '/coupons/TICKETNOW88': fixture('coupon-TICKETNOW88'),
  }))
}

const open = () => renderPage(<PaymentPage />, {
  path: '/dat-ve/:orderId/thanh-toan',
  route: '/dat-ve/TNHOLD0001/thanh-toan',
  also: [['/dat-ve/:orderId/cau-hoi', <div>TRANG CAU HOI</div>], ['/su-kien/:slug/dat-ve', <div>TRANG CHON VE</div>], ['/dat-ve/:orderId/thanh-toan/qr', <QrPayPage />]],
})

const CONSENT = /Bằng việc tiến hành đặt mua/
/** Trang QR (phương thức mặc định / ví): bấm "Tôi đã chuyển khoản" → mới gửi xác nhận đơn */
async function confirmTransfer() {
  await userEvent.click(await screen.findByRole('button', { name: /^Tôi đã chuyển khoản/ }))
}
/** Tích ô đồng ý điều khoản (dưới tổng tiền) → "Thanh Toán" (sang trang QR) → xác nhận đã chuyển khoản */
async function payNow() {
  await userEvent.click(await screen.findByRole('checkbox', { name: CONSENT }))
  await userEvent.click(screen.getByRole('button', { name: 'Thanh Toán' }))
  await confirmTransfer()
}
const fail = (message, status) => () => {
  throw Object.assign(new Error(message), { status })
}

beforeEach(() => {
  api.mockReset()
  confirmed = null
  released = 0
  window.sessionStorage.clear()
})

test('coupon: lowercase code is checked via the API and applied when the order is big enough (720.000 ≥ 500.000)', async () => {
  serve()
  open()
  await userEvent.type(await screen.findByLabelText('Mã giảm giá'), 'ticketnow88')
  await userEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
  expect(await screen.findByText('✓ Đã áp dụng TICKETNOW88')).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith('/coupons/TICKETNOW88')
  expect(screen.getByText('Tổng tiền').parentElement).toHaveTextContent(/670\.000/) // 720.000 − 50.000
  expect(screen.getByRole('button', { name: 'Thanh Toán' })).toBeInTheDocument() // nút không ghi số tiền
})

test('coupon: order below the minimum shows the minimum', async () => {
  serve({ hold: makeHold({ subtotal: 360000, total: 360000, answers: { terms: 'true' }, buyer: BUYER }) })
  open()
  await userEvent.type(await screen.findByLabelText('Mã giảm giá'), 'TICKETNOW88')
  await userEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
  expect(await screen.findByText(/Mã TICKETNOW88 áp dụng cho đơn từ 500\.000/)).toBeInTheDocument()
})

test('coupon list: best usable code first, one tap applies it, short orders see how much is missing', async () => {
  const coupons = [{ code: 'NHO10', amount: 10000, minOrder: 0 }, { code: 'TICKETNOW88', amount: 50000, minOrder: 500000 }, { code: 'TO200', amount: 200000, minOrder: 1000000 }]
  serve({ coupons })
  open()
  const list = await screen.findByRole('list', { name: 'Mã đang có' })
  expect(within(list).getAllByRole('listitem').map((li) => li.textContent.match(/^[A-Z0-9]+/)[0])).toEqual(['TICKETNOW88', 'NHO10', 'TO200'])
  expect(list).toHaveTextContent(/Mua thêm 280\.000/) // 1.000.000 − 720.000
  expect(screen.queryByRole('button', { name: 'Dùng mã TO200' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Dùng mã TICKETNOW88' }))
  expect(await screen.findByText('Đang dùng')).toBeInTheDocument()
  expect(screen.getByLabelText('Mã giảm giá')).toHaveValue('TICKETNOW88')
  expect(screen.getByText('Tổng tiền').parentElement).toHaveTextContent(/670\.000/)
})

test('coupon: removed by the button or by applying an empty box, the full price comes back and no code is sent', async () => {
  serve({ coupons: [fixture('coupon-TICKETNOW88')] })
  open()
  const total = async () => (await screen.findByText('Tổng tiền')).parentElement
  await userEvent.click(await screen.findByRole('button', { name: 'Dùng mã TICKETNOW88' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Bỏ mã' }))
  expect(screen.getByLabelText('Mã giảm giá')).toHaveValue('')
  expect(screen.queryByText(/Đã áp dụng TICKETNOW88/)).toBeNull()
  expect(await total()).toHaveTextContent(/720\.000/)
  await userEvent.click(screen.getByRole('button', { name: 'Dùng mã TICKETNOW88' }))
  await screen.findByRole('button', { name: 'Bỏ mã' })
  await userEvent.clear(screen.getByLabelText('Mã giảm giá'))
  await userEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
  expect(screen.queryByText('Vui lòng nhập mã giảm giá')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Bỏ mã' })).toBeNull()
  await payNow()
  await waitFor(() => expect(confirmed).toMatchObject({ coupon: '' }))
})

test('coupon: unknown code shows the API message', async () => {
  serve()
  open()
  await userEvent.type(await screen.findByLabelText('Mã giảm giá'), 'SAIMA')
  await userEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
  expect(await screen.findByText('Không tìm thấy API')).toBeInTheDocument()
})

test('paying sends only the method and the coupon code (buyer and answers were saved on the previous step)', async () => {
  serve()
  open()
  await userEvent.type(await screen.findByLabelText('Mã giảm giá'), 'ticketnow88')
  await userEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
  await screen.findByText('✓ Đã áp dụng TICKETNOW88')
  await userEvent.click(screen.getByRole('radio', { name: /Ví điện tử/ }))
  await userEvent.click(screen.getByRole('checkbox', { name: CONSENT }))
  await userEvent.click(screen.getByRole('button', { name: 'Thanh Toán' }))
  expect(await screen.findByText('Thanh toán bằng ví điện tử')).toBeInTheDocument()
  expect(confirmed).toBeNull() // chưa xác nhận đã trả thì chưa gửi đơn
  await confirmTransfer()
  await waitFor(() => expect(confirmed).not.toBeNull())
  expect(confirmed).toEqual({ method: 'wallet', coupon: 'TICKETNOW88' })
})

test('success: shows the e-ticket and the way to "Vé của tôi"; nothing asks before leaving any more', async () => {
  serve()
  open()
  await payNow()
  expect(await screen.findByRole('heading', { name: 'Đặt vé thành công!' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Xem vé của tôi' })).toHaveAttribute('href', '/ve-cua-toi')
  const unload = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(unload)
  expect(unload.defaultPrevented).toBe(false)
})

test('409 (expired / sold out) → message and back to the picker', async () => {
  serve({ confirm: fail('Đơn giữ chỗ đã hết hạn, vui lòng chọn lại vé', 409) })
  open()
  await payNow()
  expect(await screen.findByText('TRANG CHON VE')).toBeInTheDocument()
})

test('400 "please answer…" (opened this URL directly) → sent back to the questions', async () => {
  serve({ confirm: fail('Vui lòng trả lời: Đồng ý điều khoản?', 400) })
  open()
  await payNow()
  expect(await screen.findByText('TRANG CAU HOI')).toBeInTheDocument()
})

test('time runs out while the payment request is in flight: no redirect, no release — the success screen still shows', async () => {
  let finish
  serve({
    hold: makeHold({ buyer: BUYER, answers: { terms: 'true' } }, 1500),
    confirm: () => new Promise((resolve) => {
      finish = () => resolve({ order: PAID })
    }),
  })
  open()
  await payNow()
  await new Promise((r) => setTimeout(r, 2000)) // đồng hồ về 0 trong lúc máy chủ chưa trả lời
  expect(screen.queryByText('TRANG CHON VE')).toBeNull()
  expect(api.mock.calls.some(([, opts]) => opts?.method === 'DELETE')).toBe(false)
  finish()
  expect(await screen.findByRole('heading', { name: 'Đặt vé thành công!' })).toBeInTheDocument()
})

test('opening the payment URL before the questions were saved sends the buyer back to the questions', async () => {
  serve({ hold: makeHold({ buyer: null }) })
  open()
  expect(await screen.findByText('TRANG CAU HOI')).toBeInTheDocument()
})

test('payment can go back to the questions to edit them: "Quay lại bảng câu hỏi" — the order is kept, nothing is released', async () => {
  serve()
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Quay lại bảng câu hỏi' }))
  expect(await screen.findByText('TRANG CAU HOI')).toBeInTheDocument()
  expect(released).toBe(0)
})

test('the browser Back button on payment goes to the questions — no "Hủy đơn hàng?" dialog', async () => {
  serve()
  open()
  await screen.findByRole('button', { name: 'Thanh Toán' })
  act(() => {
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  expect(await screen.findByText('TRANG CAU HOI')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(released).toBe(0)
})

test('there is NO way back to the ticket picker from payment: no "Chọn lại vé"', async () => {
  serve()
  open()
  await screen.findByRole('button', { name: 'Thanh Toán' })
  expect(screen.queryByRole('button', { name: 'Chọn lại vé' })).toBeNull()
})

test('after paying the four-step bar ends on "Hoàn tất"', async () => {
  serve()
  open()
  await payNow()
  await screen.findByRole('heading', { name: 'Đặt vé thành công!' })
  expect(screen.getByText('Hoàn tất').closest('li')).toHaveAttribute('aria-current', 'step')
})

test('the pay button stays disabled until the terms box UNDER the total is ticked', async () => {
  serve()
  open()
  const box = await screen.findByRole('checkbox', { name: CONSENT })
  const pay = screen.getByRole('button', { name: 'Thanh Toán' })
  expect(box).not.toBeChecked()
  expect(pay).toBeDisabled()
  await userEvent.click(box)
  expect(pay).toBeEnabled()
  await userEvent.click(box)
  expect(pay).toBeDisabled()
  expect(confirmed).toBeNull()
  // vị trí: sau dòng "Tổng tiền", trước nút Thanh Toán
  const total = screen.getByText('Tổng tiền')
  expect(total.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(box.compareDocumentPosition(pay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('the terms box links to the Terms of use and the refund policy, in a new tab, without the "Hủy đơn hàng?" dialog', async () => {
  serve()
  open()
  const terms = await screen.findByRole('link', { name: 'Điều khoản sử dụng' })
  const refund = screen.getByRole('link', { name: 'Chính sách đổi trả vé' })
  expect(terms).toHaveAttribute('href', '/dieu-khoan-su-dung')
  expect(refund).toHaveAttribute('href', '/chinh-sach-doi-tra')
  for (const a of [terms, refund]) expect(a).toHaveAttribute('target', '_blank')
  await userEvent.click(terms)
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('"Thông tin nhận vé" says where the e-tickets go and who receives them', async () => {
  serve({ hold: makeHold({ buyer: { name: 'Người Nhận', email: 'nhan@x.vn', phone: '0987654321' }, answers: { terms: 'true' } }) })
  open()
  const box = (await screen.findByRole('heading', { name: 'Thông tin nhận vé' })).closest('section')
  expect(box).toHaveTextContent('Vé điện tử sẽ được hiển thị trong mục “Vé của tôi” của tài khoản a@x.vn')
  expect(box).toHaveTextContent('Người Nhận')
  expect(box).toHaveTextContent('nhan@x.vn')
  expect(box).toHaveTextContent('0987654321')
  await userEvent.click(screen.getByRole('button', { name: 'Sửa thông tin nhận vé' }))
  expect(await screen.findByText('TRANG CAU HOI')).toBeInTheDocument()
})

test('card: "Thanh Toán" opens the card form; empty form shows errors and sends nothing', async () => {
  serve()
  open()
  await userEvent.click(await screen.findByRole('radio', { name: /Visa/ }))
  await userEvent.click(screen.getByRole('checkbox', { name: CONSENT }))
  await userEvent.click(screen.getByRole('button', { name: 'Thanh Toán' }))
  expect(await screen.findByText('Thanh toán bằng thẻ')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /^Xác nhận thanh toán/ }))
  expect(screen.getByText('Chỉ nhận thẻ Visa hoặc Mastercard')).toBeInTheDocument()
  expect(confirmed).toBeNull()
})

test('resale order: needs the extra resale acknowledgement, has no coupon box and sends no coupon', async () => {
  const hold = makeHold({ kind: 'resale', buyer: BUYER, resale: { listingId: 'RSL000000001', price: 360000, originalPrice: 400000, discountPct: 10 } })
  serve({ hold })
  open()
  await userEvent.click(await screen.findByRole('checkbox', { name: CONSENT }))
  const pay = screen.getByRole('button', { name: 'Thanh Toán' })
  expect(pay).toBeDisabled() // mới tích điều khoản chung, chưa tích ô vé bán lại
  expect(screen.queryByPlaceholderText(/mã giảm giá/i)).toBeNull()
  await userEvent.click(screen.getByRole('checkbox', { name: /vé bán lại từ người dùng/i }))
  await userEvent.click(pay)
  await confirmTransfer()
  await waitFor(() => expect(confirmed).toEqual({ method: 'qr', coupon: '' }))
})

/* ---------- Đã nối tài khoản ngân hàng thật (máy chủ trả hold.payment) ---------- */
const TRANSFER = { bank: 'MB Bank', account: '0123456789', holder: 'NGUYEN VAN A', amount: 5000, total: 720000, memo: 'TNHOLD0001', qr: '000201QRTHAT', auto: true }

/** Máy chủ có tài khoản thật: paid() quyết định tiền đã về chưa */
function serveBank({ transfer = TRANSFER, hold, paid = () => false } = {}) {
  serve({ hold: makeHold({ buyer: BUYER, answers: { terms: 'true' }, payment: { auto: transfer.auto, maxAmount: 5000 }, ...hold }) })
  const base = api.getMockImplementation()
  api.mockImplementation((path, opts = {}) => {
    if (path !== '/orders/TNHOLD0001/payment') return base(path, opts)
    if (opts.method === 'POST') return Promise.resolve({ payment: transfer })
    return Promise.resolve(paid() ? { status: 'paid', order: PAID } : { status: 'pending', order: null })
  })
}
async function openQr() {
  await userEvent.click(await screen.findByRole('checkbox', { name: CONSENT }))
  await userEvent.click(screen.getByRole('button', { name: 'Thanh Toán' }))
}

test('real bank account: shows the server QR for the small amount, no "Tôi đã chuyển khoản"; tickets appear once the money arrives', async () => {
  let arrived = false
  serveBank({ paid: () => arrived })
  open()
  expect(await screen.findByRole('radio', { name: /QR ngân hàng/ })).toBeInTheDocument()
  expect(screen.queryByRole('radio', { name: /Visa/ })).toBeNull()
  expect(screen.queryByRole('radio', { name: /Ví điện tử/ })).toBeNull()
  await openQr()
  expect(await screen.findByText('0123456789')).toBeInTheDocument()
  expect(document.querySelector('[data-qr-value="000201QRTHAT"]')).not.toBeNull()
  expect(screen.getByText(/chỉ cần chuyển 5\.000/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Tôi đã chuyển khoản/ })).toBeNull()
  await new Promise((r) => setTimeout(r, 3300)) // một lượt hỏi khi tiền chưa về
  expect(screen.queryByRole('heading', { name: 'Đặt vé thành công!' })).toBeNull()
  arrived = true
  expect(await screen.findByRole('heading', { name: 'Đặt vé thành công!' }, { timeout: 4000 })).toBeInTheDocument()
  expect(confirmed).toBeNull() // trình duyệt không tự xác nhận đơn
}, 15000)

test('bank account without auto-confirm: real QR, the buyer still confirms by hand', async () => {
  serveBank({ transfer: { ...TRANSFER, auto: false } })
  open()
  await openQr()
  await userEvent.click(await screen.findByRole('button', { name: /^Tôi đã chuyển khoản 5\.000/ }))
  await waitFor(() => expect(confirmed).toEqual({ method: 'qr', coupon: '' }))
})

test('free order: nothing to transfer, confirmed straight away', async () => {
  serveBank({ hold: { subtotal: 0, total: 0 } })
  open()
  await openQr()
  await waitFor(() => expect(confirmed).toEqual({ method: 'qr', coupon: '' }))
  expect(api.mock.calls.some(([path]) => path === '/orders/TNHOLD0001/payment')).toBe(false)
})

test('the event terms open for reading right at the payment step without ticking the box', async () => {
  serve({ eventTerms: 'Không hoàn vé.\n\nMang CCCD.' })
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Điều khoản của sự kiện' }))
  const dialog = screen.getByRole('dialog', { name: 'Điều khoản của sự kiện' })
  expect(dialog).toHaveTextContent('Không hoàn vé.')
  expect(dialog).toHaveTextContent('Mang CCCD.')
  expect(dialog).not.toHaveTextContent(DEFAULT_TERMS.label)
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('checkbox', { name: CONSENT })).not.toBeChecked()
})

test('terms the organizer wrote into the built-in question are shown at payment', async () => {
  serve({ termsQuestion: { ...DEFAULT_TERMS, label: 'Tôi đủ 18 tuổi và đồng ý nội quy', help: 'Mang giấy tờ' } })
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Điều khoản của sự kiện' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Tôi đủ 18 tuổi và đồng ý nội quyMang giấy tờ')
})

test('no event terms link when the event has none', async () => {
  serve()
  open()
  await screen.findByRole('checkbox', { name: CONSENT })
  expect(screen.queryByRole('button', { name: 'Điều khoản của sự kiện' })).toBeNull()
})

test('coming back from the QR page: the coupon stored on the order is applied again and sent again', async () => {
  serveBank({ hold: { coupon: 'TICKETNOW88', discount: 50000, total: 670000 } })
  open()
  expect(await screen.findByText('✓ Đã áp dụng TICKETNOW88')).toBeInTheDocument()
  await openQr()
  await waitFor(() => expect(api).toHaveBeenCalledWith('/orders/TNHOLD0001/payment', { method: 'POST', body: { coupon: 'TICKETNOW88' } }))
})

test('coupon already used by this account: listed last as "Đã dùng", and typing it explains why', async () => {
  const used = { ...fixture('coupon-TICKETNOW88'), used: true }
  serve({ coupons: [used, { code: 'NHO10', amount: 10000, minOrder: 0, used: false }] })
  const base = api.getMockImplementation()
  api.mockImplementation((path, opts) => (path === '/coupons/TICKETNOW88' ? Promise.resolve(used) : base(path, opts)))
  open()
  const list = await screen.findByRole('list', { name: 'Mã đang có' })
  expect(within(list).getAllByRole('listitem').map((li) => li.textContent.match(/^[A-Z0-9]+/)[0])).toEqual(['NHO10', 'TICKETNOW88'])
  expect(list).toHaveTextContent('Đã dùng')
  expect(screen.queryByRole('button', { name: 'Dùng mã TICKETNOW88' })).toBeNull()
  await userEvent.type(screen.getByLabelText('Mã giảm giá'), 'TICKETNOW88')
  await userEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
  expect(await screen.findByText('Bạn đã dùng mã TICKETNOW88. Mỗi tài khoản chỉ dùng được một lần.')).toBeInTheDocument()
  expect(screen.getByText('Tổng tiền').parentElement).toHaveTextContent(/720\.000/)
})
