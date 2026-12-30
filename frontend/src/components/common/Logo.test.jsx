import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import Logo from './Logo'

afterEach(() => vi.restoreAllMocks())

const clickLogo = async (path, props) => {
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  render(
    <MemoryRouter initialEntries={[path]}>
      <Logo {...props} />
    </MemoryRouter>,
  )
  await userEvent.click(screen.getByRole('link'))
  return scrollTo
}

test.each([['ticket'], ['plain']])('đang ở trang chủ, bấm logo (%s) → cuộn về đầu trang', async (variant) => {
  expect(await clickLogo('/', { variant })).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
})

test('ở trang khác: logo chỉ chuyển trang, việc cuộn do ScrollManager lo', async () => {
  expect(await clickLogo('/ban-tin')).not.toHaveBeenCalled()
})
