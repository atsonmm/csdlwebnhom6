import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { DEFAULT_TERMS } from './questions'
import QuestionsEditor from './QuestionsEditor'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const LOADED = [
  { id: 'terms', kind: 'consent', label: 'Đồng ý điều khoản?', help: null, required: true, options: null },
  { id: 'who', kind: 'choice', label: 'Bạn đi cùng ai?', help: null, required: false, options: ['Một mình', 'Bạn bè'] },
]
const SWITCH = { name: 'Mở bảng câu hỏi' }

/** Bộ soạn có trạng thái, như trong wizard: value = null cho tới khi BTC sửa gì đó */
function Harness({ eventId, spy }) {
  const [value, setValue] = useState(null)
  return (
    <QuestionsEditor
      eventId={eventId}
      value={value}
      onChange={(v) => {
        spy(v)
        setValue(v)
      }}
    />
  )
}

const turnOn = () => userEvent.click(screen.getByRole('switch', SWITCH))
const add = (what) => userEvent.click(screen.getByRole('button', { name: `Thêm câu hỏi ${what}` }))

beforeEach(() => {
  api.mockReset()
})

test('creating: the switch is OFF and explains the 3 templates; nothing is listed and nothing is fetched', () => {
  render(<Harness spy={vi.fn()} />)
  expect(screen.getByRole('switch', SWITCH)).toHaveAttribute('aria-checked', 'false')
  for (const t of ['Điền câu trả lời', 'Chọn 1 câu trả lời', 'Chọn nhiều câu trả lời']) expect(screen.getAllByText(t, { exact: false }).length).toBeGreaterThan(0)
  expect(screen.queryByLabelText('Câu hỏi 1')).toBeNull()
  expect(screen.getByText(/Điều khoản và điều kiện/)).toBeInTheDocument() // câu này luôn có dù tắt
  expect(api).not.toHaveBeenCalled()
})

test('turning it on lists the terms question (editable text, not removable, not retyped) and the three "add" templates', async () => {
  render(<Harness spy={vi.fn()} />)
  await turnOn()
  expect(screen.getByRole('switch', SWITCH)).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByLabelText('Câu hỏi 1')).toHaveValue(DEFAULT_TERMS.label)
  expect(screen.getByLabelText('Loại câu hỏi 1')).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Xoá câu hỏi 1' })).toBeNull()
  for (const t of ['điền câu trả lời', 'chọn 1 câu trả lời', 'chọn nhiều câu trả lời']) expect(screen.getByRole('button', { name: `Thêm câu hỏi ${t}` })).toBeInTheDocument()
})

test('each template appends the right kind and reports the whole list', async () => {
  const spy = vi.fn()
  render(<Harness spy={spy} />)
  await turnOn()
  await add('điền câu trả lời')
  await add('chọn 1 câu trả lời')
  await add('chọn nhiều câu trả lời')
  const list = spy.mock.calls.at(-1)[0]
  expect(list.map((q) => q.kind)).toEqual(['consent', 'text', 'choice', 'multi'])
  expect(screen.queryByLabelText('Lựa chọn câu hỏi 2')).toBeNull() // câu điền chữ không có ô lựa chọn
  expect(screen.getByLabelText('Lựa chọn câu hỏi 3')).toBeInTheDocument()
  expect(screen.getByLabelText('Lựa chọn câu hỏi 4')).toBeInTheDocument()
  expect(screen.getByLabelText('Loại câu hỏi 4')).toHaveDisplayValue('Chọn nhiều câu trả lời')
})

test('typing a label and options feeds the list', async () => {
  const spy = vi.fn()
  render(<Harness spy={spy} />)
  await turnOn()
  await add('chọn nhiều câu trả lời')
  await userEvent.type(screen.getByLabelText('Câu hỏi 2'), 'Bạn thích gì?')
  await userEvent.type(screen.getByLabelText('Lựa chọn câu hỏi 2'), 'Nhạc{Enter}Kịch')
  expect(spy.mock.calls.at(-1)[0][1]).toMatchObject({ kind: 'multi', label: 'Bạn thích gì?', optionsText: 'Nhạc\nKịch' })
})

test('up / down reorder and remove work on custom questions', async () => {
  render(<Harness spy={vi.fn()} />)
  await turnOn()
  await add('điền câu trả lời')
  await add('điền câu trả lời')
  await userEvent.type(screen.getByLabelText('Câu hỏi 2'), 'A')
  await userEvent.type(screen.getByLabelText('Câu hỏi 3'), 'B')
  await userEvent.click(screen.getByRole('button', { name: 'Lên câu hỏi 3' }))
  expect(screen.getByLabelText('Câu hỏi 2')).toHaveValue('B')
  expect(screen.getByLabelText('Câu hỏi 3')).toHaveValue('A')
  expect(screen.getByRole('button', { name: 'Xuống câu hỏi 3' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Lên câu hỏi 1' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Xoá câu hỏi 2' }))
  expect(screen.queryByLabelText('Câu hỏi 3')).toBeNull()
  expect(screen.getByLabelText('Câu hỏi 2')).toHaveValue('A')
})

test('turning it OFF again drops the custom questions and keeps only the terms question', async () => {
  const spy = vi.fn()
  render(<Harness spy={spy} />)
  await turnOn()
  await add('điền câu trả lời')
  await userEvent.click(screen.getByRole('switch', SWITCH))
  expect(screen.queryByLabelText('Câu hỏi 1')).toBeNull()
  const last = spy.mock.calls.at(-1)[0]
  expect(last).toHaveLength(1)
  expect(last[0].id).toBe('terms')
})

test('editing: saved custom questions switch it on by itself; the saved list shows only after loading and reports a change only after an edit', async () => {
  const spy = vi.fn()
  api.mockImplementation(() => Promise.resolve({ questions: LOADED }))
  render(<Harness eventId={42} spy={spy} />)
  expect(screen.getByText('Đang tải bảng câu hỏi…')).toBeInTheDocument()
  expect(await screen.findByLabelText('Câu hỏi 2')).toHaveValue('Bạn đi cùng ai?')
  expect(screen.getByRole('switch', SWITCH)).toHaveAttribute('aria-checked', 'true')
  expect(api).toHaveBeenCalledWith('/organizer/events/42/questions')
  expect(screen.getByLabelText('Lựa chọn câu hỏi 2')).toHaveValue('Một mình\nBạn bè')
  expect(spy).not.toHaveBeenCalled()
  await userEvent.type(screen.getByLabelText('Mô tả câu hỏi 2'), 'Chọn một')
  expect(spy.mock.calls.at(-1)[0][1]).toMatchObject({ id: 'who', help: 'Chọn một' })
})

test('editing: an event that only has the terms question opens with the switch OFF', async () => {
  api.mockImplementation(() => Promise.resolve({ questions: [LOADED[0]] }))
  render(<Harness eventId={42} spy={vi.fn()} />)
  await waitFor(() => expect(screen.getByRole('switch', SWITCH)).toBeInTheDocument())
  expect(screen.getByRole('switch', SWITCH)).toHaveAttribute('aria-checked', 'false')
  expect(screen.queryByLabelText('Câu hỏi 1')).toBeNull()
})

test('editing: a failed load LOCKS the editor (no default list that could wipe saved questions) and offers a retry', async () => {
  const spy = vi.fn()
  let attempt = 0
  api.mockImplementation(() => {
    attempt += 1
    return attempt === 1
      ? Promise.reject(Object.assign(new Error('Mất kết nối'), { status: 0 }))
      : Promise.resolve({ questions: LOADED })
  })
  render(<Harness eventId={42} spy={spy} />)
  expect(await screen.findByText(/Không tải được bảng câu hỏi: Mất kết nối/)).toBeInTheDocument()
  expect(screen.queryByRole('switch', SWITCH)).toBeNull()
  expect(screen.queryByLabelText('Câu hỏi 1')).toBeNull()
  expect(spy).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByLabelText('Câu hỏi 2')).toHaveValue('Bạn đi cùng ai?')
  expect(within(screen.getByRole('switch', SWITCH).closest('section') ?? document.body).getByRole('button', { name: 'Thêm câu hỏi điền câu trả lời' })).toBeInTheDocument()
})
