import { expect, test } from 'vitest'
import { joinLink } from './joinLink'

test('finds the first http(s) link in what the organizer typed', () => {
  expect(joinLink('https://zoom.us/j/1?pwd=a')).toBe('https://zoom.us/j/1?pwd=a')
  expect(joinLink('Vào phòng (https://meet.google.com/abc-def), mật khẩu 123.')).toBe('https://meet.google.com/abc-def')
  expect(joinLink('zoom.us/j/123')).toBe('https://zoom.us/j/123')
})

test('plain instructions and unsafe schemes are not links', () => {
  for (const text of ['Link sẽ gửi qua email', 'javascript:alert(1)', 'hoi@btc.vn', '', null]) expect(joinLink(text)).toBeNull()
})
