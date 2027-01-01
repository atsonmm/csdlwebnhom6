import { expect, test } from 'vitest'
import { customerOrder } from '@/test/customerOrder'
import { searchOrders } from './orderSearch'

const k = customerOrder().tickets[0]
const A = customerOrder({ tickets: [{ ...k, seat: 'Ghế C12' }] }) // Đêm Nhạc Đang Bán · Nhà hát Lớn · VIP · K7QF-29XM
const B = customerOrder({ id: 'TNKHACKHAC', title: 'Anh Em Vượt Núi', venue: 'Mỹ Đình', items: [{ tierId: 'g', name: 'GA 2B', price: 1, qty: 1 }], tickets: [] })
const find = (q) => searchOrders([A, B], q).map((o) => o.id)

test.each([
  ['anh em vuot nui', [B.id]], // không dấu
  ['ĐÊM nhạc', [A.id]],
  ['my dinh', [B.id]],
  ['tnp9a4', [A.id]], // mã đơn
  ['k7qf-29xm', [A.id]],
  ['K7QF29XM', [A.id]], // mã vé gõ liền
  ['c12', [A.id]],
  ['núi 2b', [B.id]], // mọi từ phải khớp, không cần đúng thứ tự
  ['núi vip', []],
  ['   ', [A.id, B.id]],
])('"%s"', (q, ids) => {
  expect(find(q)).toEqual(ids)
})
