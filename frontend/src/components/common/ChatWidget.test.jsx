import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import ChatWidget from './ChatWidget'
import { api } from '@/services/api'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

Element.prototype.scrollTo ??= () => {} // jsdom không có scrollTo

it('hiện **đậm** của AI thành chữ đậm, không chèn HTML thô, giữ nguyên câu người dùng gõ', async () => {
  api.mockResolvedValue({ reply: '1. **Tour Đêm**: <b>199.000đ</b>', mode: 'ai', tools: [] })
  render(<ChatWidget />)
  fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý TicketNhịp' }))
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'tìm **tour**' } })
  fireEvent.click(screen.getByRole('button', { name: 'Gửi' }))

  const bold = await screen.findByText('Tour Đêm')
  expect(bold.tagName).toBe('STRONG')
  expect(bold.parentElement).toHaveTextContent('1. Tour Đêm: <b>199.000đ</b>')
  expect(screen.getByText('tìm **tour**')).toBeInTheDocument()
})
