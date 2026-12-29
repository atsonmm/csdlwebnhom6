import { afterEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Logo from './Logo'

afterEach(() => vi.restoreAllMocks())

const clickAt = (path) => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  render(<MemoryRouter initialEntries={[path]}><Logo /></MemoryRouter>)
  fireEvent.click(screen.getByRole('link'))
  return scroll
}

it('đang ở trang chủ: bấm logo cuộn lên đầu trang', () => {
  expect(clickAt('/')).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
})

it('đang ở trang khác: để App cuộn khi đổi trang', () => {
  expect(clickAt('/blog')).not.toHaveBeenCalled()
})
