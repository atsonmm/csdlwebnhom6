import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import { savePaymentImage } from '@/utils/ticketImage'
import { USER, makeHold } from './checkoutFixtures'
import QrPayPage from './QrPayPage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))
vi.mock('@/utils/ticketImage', async (real) => ({ ...(await real()), savePaymentImage: vi.fn() }))

const BUYER = { name: 'Khách A', email: 'a@x.vn', phone: '0912345678' }
const PAID = {
  id: 'TNHOLD0001', status: 'paid', slug: 'ev-1', title: 'Kịch', showId: 's1', start: '2026-11-22T16:00:00+07:00',
  startTime: '16:00', endTime: '18:00', venue: 'Nhà hát', address: '', items: [], buyer: BUYER, method: 'qr',
  subtotal: 720000, discount: 0, total: 720000, createdAt: '2026-11-11T10:00:00+07:00',
  tickets: [{ code: 'AAAA-BBBB', name: 'Vé thường', price: 360000, seat: null }],
}
const TRANSFER = { bank: 'BIDV', account: '0123456789', holder: 'NGUYEN VAN A', amount: 5000, total: 670000, memo: 'TNHOLD0001', qr: '000201QRTHAT', auto: true }
const fail = (message, status) => Object.assign(new Error(message), { status })

let started
let released
beforeEach(() => {
  api.mockReset()
  started = []
  released = 0
  window.sessionStorage.clear()
})

/** Mở thẳng địa chỉ trang QR = đúng tình huống khách tải lại trang */
function open({ hold, start = () => ({ payment: TRANSFER }), paid = () => false } = {}) {
  api.mockImplementation(fakeApi({
    '/auth/me': { user: USER },
    '/orders': { orders: [] },
    '/orders/TNHOLD0001/hold': (p, o) => {
      if (o.method === 'DELETE') released += 1
      return { hold: makeHold({ buyer: BUYER, payment: { auto: true, maxAmount: 5000 }, ...hold }) }
    },
    '/orders/TNHOLD0001/payment': (p, o) => {
      if (o.method !== 'POST') return paid() ? { status: 'paid', order: PAID } : { status: 'pending', order: null }
      started.push(o.body)
      return start()
    },
  }))
  return renderPage(<QrPayPage />, {
    path: '/dat-ve/:orderId/thanh-toan/qr',
    route: '/dat-ve/TNHOLD0001/thanh-toan/qr',
    also: [['/dat-ve/:orderId/thanh-toan', <div>TRANG THANH TOAN</div>], ['/dat-ve/:orderId/cau-hoi', <div>TRANG CAU HOI</div>], ['/su-kien/:slug/dat-ve', <div>TRANG CHON VE</div>]],
  })
}

test('reloading the page brings the QR back and keeps the coupon stored on the order', async () => {
  open({ hold: { coupon: 'TICKETNOW88', discount: 50000, total: 670000 } })
  expect(await screen.findByRole('img', { name: 'Mã QR chuyển khoản' })).toHaveAttribute('data-qr-value', '000201QRTHAT')
  expect(started).toEqual([{ coupon: 'TICKETNOW88' }])
  expect(screen.getByText('Số tiền cần chuyển').parentElement).toHaveTextContent(/5\.000.*670\.000/)
  expect(screen.getByText('TNHOLD0001')).toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveTextContent(/14:/)
})

test('tickets appear by themselves once the money arrives', async () => {
  let arrived = false
  open({ paid: () => arrived })
  expect(await screen.findByText('Đang chờ tiền về…')).toBeInTheDocument()
  arrived = true
  expect(await screen.findByRole('heading', { name: 'Đặt vé thành công!' }, { timeout: 4000 })).toBeInTheDocument()
}, 10000)

test('409 because the money has just arrived shows the tickets, not "time is up"', async () => {
  open({ start: () => { throw fail('Đơn giữ chỗ đã hết hạn', 409) }, paid: () => true })
  expect(await screen.findByRole('heading', { name: 'Đặt vé thành công!' })).toBeInTheDocument()
})

test('409 on an unpaid order goes back to the ticket picker', async () => {
  open({ start: () => { throw fail('Đơn giữ chỗ đã hết hạn', 409) } })
  expect(await screen.findByText('TRANG CHON VE')).toBeInTheDocument()
})

test('a network error offers a retry', async () => {
  let down = true
  open({ start: () => { if (down) throw fail('Mất kết nối', 0); return { payment: TRANSFER } } })
  expect(await screen.findByRole('alert')).toHaveTextContent('Mất kết nối')
  down = false
  await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByText('0123456789')).toBeInTheDocument()
})

test('browser Back and the back button go to the payment page and keep the order', async () => {
  open()
  await screen.findByText('0123456789')
  act(() => {
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  expect(await screen.findByText('TRANG THANH TOAN')).toBeInTheDocument()
  expect(released).toBe(0)
})

test('no real bank account on the server: this page hands over to the payment page', async () => {
  open({ hold: { payment: null } })
  expect(await screen.findByText('TRANG THANH TOAN')).toBeInTheDocument()
  await waitFor(() => expect(started).toEqual([]))
})

test('the QR can be saved as a picture with the transfer details; a failure suggests a screenshot', async () => {
  savePaymentImage.mockResolvedValueOnce(true).mockRejectedValueOnce(new Error('x'))
  open()
  const button = await screen.findByRole('button', { name: 'Lưu ảnh QR' })
  await userEvent.click(button)
  expect(await screen.findByText('Đã lưu ảnh QR')).toBeInTheDocument()
  const info = savePaymentImage.mock.calls[0][0]
  expect(info).toMatchObject({ memo: 'TNHOLD0001', qr: '000201QRTHAT' })
  const rows = Object.fromEntries(info.rows)
  expect(rows).toMatchObject({ 'Ngân hàng': 'BIDV', 'Số tài khoản': '0123456789', 'Nội dung': 'TNHOLD0001' })
  expect(rows['Số tiền']).toMatch(/^5\.000/)
  expect(rows['Chỉ chuyển trước']).toMatch(/^\d\d:\d\d, /)
  await userEvent.click(button)
  expect(await screen.findByText(/chụp màn hình mã QR/)).toBeInTheDocument()
})
