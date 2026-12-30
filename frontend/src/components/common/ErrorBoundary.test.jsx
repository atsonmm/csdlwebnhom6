import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import ErrorBoundary from './ErrorBoundary'

let broken
const Page = () => {
  if (broken) throw new Error('hỏng')
  return <p>Nội dung trang</p>
}

beforeEach(() => {
  broken = true
  vi.spyOn(console, 'error').mockImplementation(() => {}) // React in lỗi ra console, không cần trong kết quả test
})
afterEach(() => vi.restoreAllMocks())

test('a page that crashes shows the error screen instead of a blank page', () => {
  render(<ErrorBoundary><Page /></ErrorBoundary>)
  expect(screen.getByRole('alert')).toHaveTextContent('Trang này đang gặp trục trặc')
  expect(screen.getByRole('button', { name: 'Tải lại trang' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/')
})

test('going back in the browser leaves the error screen', () => {
  render(<ErrorBoundary><Page /></ErrorBoundary>)
  broken = false
  fireEvent.popState(window)
  expect(screen.getByText('Nội dung trang')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('a healthy page is shown as is', () => {
  broken = false
  render(<ErrorBoundary><Page /></ErrorBoundary>)
  expect(screen.getByText('Nội dung trang')).toBeInTheDocument()
})
