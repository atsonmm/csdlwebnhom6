import { expect, test } from 'vitest'
import { directionsUrl, mapEmbedUrl, mapQuery } from './maps'

test('mapQuery: address, else venue + city, nothing for online events', () => {
  expect(mapQuery({ address: ' 1 Tràng Tiền, Hà Nội ', venue: 'Nhà hát', city: 'Hà Nội' })).toBe('1 Tràng Tiền, Hà Nội')
  expect(mapQuery({ address: '', venue: 'Nhà hát', city: 'Hà Nội' })).toBe('Nhà hát, Hà Nội')
  expect(mapQuery({ address: 'Zoom', isOnline: true })).toBeNull()
})

test('mapQuery: adds the city when the address does not name it', () => {
  expect(mapQuery({ address: '240 Ba Tháng Hai, Quận 10', city: 'Hồ Chí Minh' })).toBe('240 Ba Tháng Hai, Quận 10, TP. Hồ Chí Minh')
  expect(mapQuery({ address: 'Phường Thủ Đức, TP.HCM', city: 'TP.HCM' })).toBe('Phường Thủ Đức, TP.HCM')
  expect(mapQuery({ address: 'Phường Thủ Đức, TP.HCM', city: 'Hồ Chí Minh' })).toBe('Phường Thủ Đức, TP.HCM') // cách ghi khác của cùng thành phố
  expect(mapQuery({ address: '5 Trần Phú', city: 'Đà Nẵng' })).toBe('5 Trần Phú, Đà Nẵng')
})

test('mapQuery: a vague address also gets the venue, only for organizer events (sample venues are made up)', () => {
  const place = { venue: 'Sân vận động Mỹ Đình', address: 'Phường Từ Liêm', city: 'Hà Nội' }
  expect(mapQuery({ ...place, organizer: { id: 14 } })).toBe('Sân vận động Mỹ Đình, Phường Từ Liêm, Hà Nội')
  expect(mapQuery({ ...place, organizer: { id: null } })).toBe('Phường Từ Liêm, Hà Nội')
  // địa chỉ đã ghi sẵn tên địa điểm: không lặp lại
  expect(mapQuery({ ...place, address: 'sân vận động Mỹ Đình, Phường Từ Liêm', organizer: { id: 14 } })).toBe('sân vận động Mỹ Đình, Phường Từ Liêm, Hà Nội')
  // có số nhà + tên đường: địa chỉ đủ chính xác, thêm tên dễ ra nhiều điểm
  for (const address of ['1 Đinh Lễ, Hoàn Kiếm', 'Số 12A/3 Nguyễn Huệ']) {
    expect(mapQuery({ ...place, address, organizer: { id: 14 } })).toBe(`${address}, Hà Nội`)
  }
})

test('links keep special characters of the address inside the parameter', () => {
  const place = 'Số 5 & 7, ngõ #3, Hà Nội'
  expect(new URL(directionsUrl(place)).searchParams.get('destination')).toBe(place)
  expect(new URL(mapEmbedUrl(place, 'en')).searchParams.get('q')).toBe(place)
})
