import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import ShareMenu from './ShareMenu'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const EVENT = { slug: 'dem-nhac', title: 'Đêm nhạc' }
const URL_ = `${window.location.origin}/su-kien/dem-nhac`
const item = (name) => screen.getByRole('menuitem', { name })
const open = async () => {
  const user = userEvent.setup()
  const copied = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
  renderPage(<ShareMenu event={EVENT} />, { path: '*', route: '/su-kien/dem-nhac?x=1' })
  await user.click(screen.getByRole('button', { name: 'Chia sẻ' }))
  return { user, copied }
}

beforeEach(() => {
  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/orders': { orders: [] } }))
})
afterEach(() => {
  vi.restoreAllMocks()
  delete navigator.share
})

test('Facebook gets the address of the event; "Ứng dụng khác" is hidden when the device cannot share', async () => {
  await open()
  expect(new URL(item('Facebook').href).searchParams.get('u')).toBe(URL_)
  expect(screen.getAllByRole('menuitem')).toHaveLength(3)
})

test('copy link: copies, says so and closes the menu', async () => {
  const { user, copied } = await open()
  await user.click(item('Sao chép liên kết'))
  expect(copied).toHaveBeenCalledWith(URL_)
  expect(await screen.findByText('Đã sao chép liên kết sự kiện')).toBeInTheDocument()
  expect(screen.queryByRole('menu')).toBeNull()
})

test('Zalo: the link is copied, ready to paste', async () => {
  const { user, copied } = await open()
  expect(item('Zalo')).toHaveAttribute('href', 'https://chat.zalo.me/')
  await user.click(item('Zalo'))
  expect(copied).toHaveBeenCalledWith(URL_)
  expect(await screen.findByText('Đã sao chép liên kết, dán vào Zalo để gửi')).toBeInTheDocument()
})

test('a device that can share opens its own share sheet', async () => {
  navigator.share = vi.fn().mockRejectedValue(new Error('đóng bảng'))
  const { user } = await open()
  await user.click(item('Ứng dụng khác…'))
  expect(navigator.share).toHaveBeenCalledWith({ title: 'Đêm nhạc', url: URL_ })
})

test('copy blocked by the browser: says how to copy by hand', async () => {
  const { user, copied } = await open()
  copied.mockRejectedValue(new Error('blocked'))
  await user.click(item('Sao chép liên kết'))
  expect(await screen.findByText('Không sao chép được, hãy copy từ thanh địa chỉ')).toBeInTheDocument()
})
