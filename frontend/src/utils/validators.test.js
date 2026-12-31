import { expect, test } from 'vitest'
import { hasWords, isEmail, isPersonName, personError } from './validators'

test('tên người', () => {
  for (const ok of ['An', 'Nguyễn Văn An', "O'Brien", 'Jean-Luc', 'TS. Trần Đức', '山田 太郎', 'Nguyễn'.normalize('NFD')]) expect(isPersonName(ok), ok).toBe(true)
  for (const bad of ['', 'A', '12345', 'An 123', '!!!', '😀😀', '<b>An</b>', 'a@x.vn', '- -', 'x'.repeat(81)]) expect(isPersonName(bad), bad).toBe(false)
  expect(personError(' ', 'Thiếu tên')).toBe('Thiếu tên')
})

test('email và tiêu đề', () => {
  expect(isEmail(' an.nguyen+ve@hus.edu.vn ')).toBe(true)
  for (const bad of ['!!!@###.$$', 'a@b..com', 'ă@x.vn', 'a@x']) expect(isEmail(bad), bad).toBe(false)
  expect(hasWords('1989')).toBe(true)
  expect(hasWords('!!! 😀😀')).toBe(false)
  expect(hasWords('W'.repeat(41))).toBe(false)
})
