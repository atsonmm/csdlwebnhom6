import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import ReportEvent from './ReportEvent'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const EVENT = { slug: 'dem-nhac', title: 'Đêm nhạc', organizer: { id: 7, name: 'Công ty Thử' } }
let user
const send = vi.fn()

beforeEach(() => {
  user = { id: 1, name: 'An', email: 'an@x.vn', role: 'customer' }
  send.mockReset()
  send.mockImplementation(() => ({ ok: true }))
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': () => ({ user }),
    '/orders': { orders: [] },
    '/events/dem-nhac/report': (_p, opts) => send(opts.body),
  }))
})

const openDialog = async () => {
  renderPage(<ReportEvent event={EVENT} />)
  await waitFor(() => expect(api).toHaveBeenCalledWith('/orders'))
  await userEvent.click(screen.getByRole('button', { name: 'Báo cáo sự kiện' }))
  await screen.findByRole('dialog', { name: 'Báo cáo sự kiện' })
  return screen.getByRole('button', { name: 'Gửi báo cáo' })
}

test('a reason is required, then the report is sent once', async () => {
  const submit = await openDialog()
  expect(submit).toBeDisabled()
  await userEvent.click(screen.getByRole('radio', { name: 'Sai thông tin' }))
  await userEvent.click(submit)
  expect(send).toHaveBeenCalledWith({ reason: 'wrong_info', detail: '' })
  expect(await screen.findByRole('button', { name: 'Đã gửi báo cáo' })).toBeDisabled()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('"other" needs a description; a refusal is shown and the text is kept', async () => {
  send.mockImplementation(() => { throw new Error('Bạn đã báo cáo sự kiện này rồi') })
  const submit = await openDialog()
  await userEvent.click(screen.getByRole('radio', { name: 'Lý do khác' }))
  expect(submit).toBeDisabled()
  const box = screen.getByLabelText(/Mô tả vấn đề/)
  await userEvent.type(box, 'Địa điểm đã đóng cửa')
  await userEvent.click(submit)
  expect(await screen.findByRole('alert')).toHaveTextContent('Bạn đã báo cáo sự kiện này rồi')
  expect(box).toHaveValue('Địa điểm đã đóng cửa')
})

test('guest is asked to sign in first', async () => {
  user = null
  renderPage(<ReportEvent event={EVENT} />)
  await userEvent.click(screen.getByRole('button', { name: 'Báo cáo sự kiện' }))
  expect(await screen.findByRole('dialog')).not.toHaveAccessibleName('Báo cáo sự kiện')
})
