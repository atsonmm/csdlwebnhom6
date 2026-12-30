import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import ContactOrganizer from './ContactOrganizer'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const EVENT = { slug: 'dem-nhac', title: 'Đêm nhạc & thơ', canContact: true, organizer: { id: 7, name: 'Công ty Thử' } }
const QUESTION = 'Có chỗ gửi xe máy không ạ?'
let user
let send

beforeEach(() => {
  user = { id: 1, name: 'An', email: 'an@x.vn', role: 'customer' }
  send = vi.fn(() => ({ ok: true }))
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': () => ({ user }),
    '/orders': { orders: [] },
    '/events/dem-nhac/contact': (_path, opts) => send(opts),
  }))
})

const openDialog = async () => {
  renderPage(<ContactOrganizer event={EVENT} />)
  await waitFor(() => expect(api).toHaveBeenCalledWith('/orders'))
  await userEvent.click(screen.getByRole('button', { name: 'Liên hệ' }))
  return screen.findByRole('dialog', { name: 'Hỏi Ban tổ chức' })
}

test('sends the question, says so and closes; tells the asker their email is shared', async () => {
  const dialog = await openDialog()
  expect(dialog).toHaveTextContent('an@x.vn')
  const submit = screen.getByRole('button', { name: 'Gửi câu hỏi' })
  expect(submit).toBeDisabled()
  await userEvent.type(screen.getByLabelText(/Câu hỏi của bạn/), QUESTION)
  await userEvent.click(submit)
  expect(send).toHaveBeenCalledWith({ method: 'POST', body: { message: QUESTION } })
  expect(await screen.findByText(/Đã gửi câu hỏi/)).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('when it cannot be sent, the reason is shown and the question is kept', async () => {
  send.mockImplementation(() => { throw new Error('Chưa gửi được câu hỏi.') })
  await openDialog()
  await userEvent.type(screen.getByLabelText(/Câu hỏi của bạn/), QUESTION)
  await userEvent.click(screen.getByRole('button', { name: 'Gửi câu hỏi' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Chưa gửi được câu hỏi.')
  expect(screen.getByLabelText(/Câu hỏi của bạn/)).toHaveValue(QUESTION)
})

test('no contact email on the event: no button', () => {
  renderPage(<ContactOrganizer event={{ ...EVENT, canContact: false }} />)
  expect(screen.queryByRole('button', { name: 'Liên hệ' })).toBeNull()
})
