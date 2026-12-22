import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { Steps } from './BookingParts'

test('four steps in the booking order: Chọn vé → Bảng câu hỏi → Thanh toán → Hoàn tất', () => {
  render(<Steps step={1} />)
  expect(screen.getAllByRole('listitem').map((li) => li.textContent.replace(/^\d+/, ''))).toEqual(['Chọn vé', 'Bảng câu hỏi', 'Thanh toán', 'Hoàn tất'])
})

test('the current step is announced and the earlier ones are marked done', () => {
  render(<Steps step={3} />)
  expect(screen.getByText('Thanh toán').closest('li')).toHaveAttribute('aria-current', 'step')
  expect(screen.getByText('Bảng câu hỏi').closest('li')).not.toHaveAttribute('aria-current')
  expect(screen.getByText('Hoàn tất').closest('li')).not.toHaveAttribute('aria-current')
})
