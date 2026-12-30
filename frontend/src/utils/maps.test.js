import { expect, test } from 'vitest'
import { directionsUrl, mapEmbedUrl, mapQuery } from './maps'

test('mapQuery: address, else venue + city, nothing for online events', () => {
  expect(mapQuery({ address: ' 1 Tràng Tiền, Hà Nội ', venue: 'Nhà hát', city: 'Hà Nội' })).toBe('1 Tràng Tiền, Hà Nội')
  expect(mapQuery({ address: '', venue: 'Nhà hát', city: 'Hà Nội' })).toBe('Nhà hát, Hà Nội')
  expect(mapQuery({ address: 'Zoom', isOnline: true })).toBeNull()
})

test('links keep special characters of the address inside the parameter', () => {
  const place = 'Số 5 & 7, ngõ #3, Hà Nội'
  expect(new URL(directionsUrl(place)).searchParams.get('destination')).toBe(place)
  expect(new URL(mapEmbedUrl(place, 'en')).searchParams.get('q')).toBe(place)
})
