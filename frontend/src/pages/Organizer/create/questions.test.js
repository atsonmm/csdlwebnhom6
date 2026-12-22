import { expect, test } from 'vitest'
import { DEFAULT_TERMS, KIND_LABEL, MAX_QUESTIONS, newQuestion, questionErrors, toPayload } from './questions'

const ok = (over = {}) => ({ ...newQuestion(), label: 'Bạn biết sự kiện qua đâu?', ...over })

test('a new question is an optional text question without id (the server assigns one)', () => {
  expect(newQuestion()).toMatchObject({ id: undefined, kind: 'text', label: '', help: '', required: false, options: null })
})

test('the three Ticketbox templates: fill in / pick one / pick several', () => {
  expect(KIND_LABEL).toMatchObject({ text: 'Điền câu trả lời', choice: 'Chọn 1 câu trả lời', multi: 'Chọn nhiều câu trả lời' })
  expect(newQuestion('choice')).toMatchObject({ kind: 'choice', required: false })
  expect(newQuestion('multi')).toMatchObject({ kind: 'multi', required: false })
})

test('the list is valid with just the terms question and with well-formed extras', () => {
  expect(questionErrors([DEFAULT_TERMS])).toBe('')
  expect(questionErrors([DEFAULT_TERMS, ok(), ok({ kind: 'choice', label: 'Đi cùng ai?', optionsText: 'Một mình\nBạn bè' })])).toBe('')
})

test.each([
  [[DEFAULT_TERMS, ok({ label: '   ' })], 'Câu hỏi 2: nhập nội dung câu hỏi'],
  [[DEFAULT_TERMS, ok({ label: 'x'.repeat(201) })], 'Câu hỏi 2: nội dung tối đa 200 ký tự'],
  [[DEFAULT_TERMS, ok({ kind: 'choice', optionsText: 'Chỉ một' })], 'Câu hỏi 2: cần 2–8 lựa chọn khác nhau, mỗi lựa chọn một dòng'],
  [[DEFAULT_TERMS, ok({ kind: 'multi', optionsText: 'Chỉ một' })], 'Câu hỏi 2: cần 2–8 lựa chọn khác nhau, mỗi lựa chọn một dòng'],
  [[DEFAULT_TERMS, ok({ kind: 'choice', optionsText: 'A\nA' })], 'Câu hỏi 2: cần 2–8 lựa chọn khác nhau, mỗi lựa chọn một dòng'],
  [[DEFAULT_TERMS, ok({ kind: 'choice', optionsText: Array.from({ length: 9 }, (_, i) => `L${i}`).join('\n') })], 'Câu hỏi 2: cần 2–8 lựa chọn khác nhau, mỗi lựa chọn một dòng'],
  [[DEFAULT_TERMS, ...Array.from({ length: MAX_QUESTIONS }, () => ok())], `Tối đa ${MAX_QUESTIONS} câu hỏi`],
])('questionErrors names the first problem (%#)', (items, message) => {
  expect(questionErrors(items)).toBe(message)
})

test('toPayload sends only what the API takes: options from the typed lines, local fields dropped', () => {
  const items = [DEFAULT_TERMS, { ...ok({ kind: 'choice', help: ' Chọn một ', optionsText: ' Một mình \n\nBạn bè ' }), _key: 'k1' }, ok()]
  expect(toPayload([...items, ok({ kind: 'multi', optionsText: 'X\nY' })]).at(-1)).toMatchObject({ kind: 'multi', options: ['X', 'Y'] })
  expect(toPayload(items)).toEqual([
    { id: 'terms', kind: 'consent', label: DEFAULT_TERMS.label, help: '', required: true, options: null },
    { id: undefined, kind: 'choice', label: 'Bạn biết sự kiện qua đâu?', help: 'Chọn một', required: false, options: ['Một mình', 'Bạn bè'] },
    { id: undefined, kind: 'text', label: 'Bạn biết sự kiện qua đâu?', help: '', required: false, options: null },
  ])
})
