import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import ContentEditor from './ContentEditor'
import { parseContent, serializeContent } from './contentBlocks'

vi.mock('@/services/api', () => ({ upload: vi.fn(), api: vi.fn() }))

const A = '/api/uploads/' + 'a'.repeat(32) + '.jpg'

function Harness({ initial }) {
  const [d, setD] = useState(() => {
    const content = parseContent(initial, [])
    return { content, description: serializeContent(content), introImages: [] }
  })
  return (
    <>
      <ContentEditor d={d} set={(patch) => setD((x) => ({ ...x, ...patch }))} />
      <output data-testid="desc">{d.description}</output>
      <output data-testid="intro">{JSON.stringify(d.introImages)}</output>
    </>
  )
}

describe('ContentEditor: chữ và ảnh xen kẽ tuỳ ý', () => {
  it('thêm đoạn chữ / thêm ảnh, đổi thứ tự và xoá — description luôn khớp thứ tự khối', async () => {
    render(<Harness initial="Đoạn mở đầu của sự kiện." />)
    await userEvent.click(screen.getByRole('button', { name: /Thêm đoạn chữ/ }))
    await userEvent.type(screen.getByLabelText('Đoạn chữ 2'), 'Đoạn kết thúc.')
    expect(screen.getByTestId('desc')).toHaveTextContent('Đoạn mở đầu của sự kiện. Đoạn kết thúc.')

    await userEvent.click(screen.getByRole('button', { name: /Thêm ảnh/ }))
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    // ảnh chưa chọn file thì chưa vào description
    expect(screen.getByTestId('desc').textContent).not.toContain('![](')

    // chuyển đoạn 2 lên trước đoạn 1
    const second = screen.getAllByRole('listitem')[1]
    await userEvent.click(within(second).getByRole('button', { name: 'Chuyển lên' }))
    expect(screen.getByTestId('desc').textContent.startsWith('Đoạn kết thúc.')).toBe(true)

    // xoá khối ảnh rỗng → còn 2 khối
    const last = screen.getAllByRole('listitem')[2]
    await userEvent.click(within(last).getByRole('button', { name: 'Xoá khối này' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByTestId('intro')).toHaveTextContent('[]')
  })

  it('nội dung có sẵn ảnh: giữ ảnh ở đúng vị trí giữa hai đoạn chữ', () => {
    render(<Harness initial={`Trước ảnh\n\n![](${A})\n\nSau ảnh`} />)
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(within(items[0]).getByLabelText('Đoạn chữ 1')).toHaveValue('Trước ảnh')
    expect(within(items[2]).getByLabelText('Đoạn chữ 3')).toHaveValue('Sau ảnh')
    expect(screen.getByTestId('desc')).toHaveTextContent(`![](${A})`)
  })

  it('không ghi sẵn giới hạn; thêm tới ảnh thứ 10 mới báo và khoá nút, xoá bớt thì thêm lại được', async () => {
    render(<Harness initial="Đoạn mở đầu của sự kiện." />)
    const add = screen.getByRole('button', { name: /Thêm ảnh/ })
    for (let i = 0; i < 9; i++) await userEvent.click(add)
    expect(screen.queryByText(/Đã đủ/)).toBeNull()
    expect(document.body.textContent).not.toMatch(/10 ảnh/)
    await userEvent.click(add)
    expect(screen.getByText('Đã đủ 10 ảnh, không thể thêm ảnh nữa.')).toBeInTheDocument()
    expect(add).toBeDisabled()
    await userEvent.click(within(screen.getAllByRole('listitem')[10]).getByRole('button', { name: 'Xoá khối này' }))
    expect(screen.queryByText(/Đã đủ 10 ảnh/)).toBeNull()
    expect(add).toBeEnabled()
  })
})
