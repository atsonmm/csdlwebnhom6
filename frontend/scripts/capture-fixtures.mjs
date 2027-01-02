/* Chụp phản hồi của API FastAPI thật → src/test/fixtures/*.json (dữ liệu cho test giao diện).
   Cần backend đang chạy ở http://localhost:8000 với CSDL dev đã nạp (python -m app.seed).
     node scripts/capture-fixtures.mjs
   Tạo tạm một Ban tổ chức + sự kiện (đã duyệt) + một đơn để chụp dữ liệu dashboard, rồi xoá đi. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = process.env.API_BASE || 'http://localhost:8000/api'
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../src/test/fixtures')
mkdirSync(OUT, { recursive: true })

/** Client giữ cookie phiên giống trình duyệt */
function client() {
  let cookie = ''
  return async (path, { method = 'GET', body } = {}) => {
    const res = await fetch(BASE + path, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    const data = await res.json()
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(data)}`)
    return data
  }
}

const save = (name, data) => {
  writeFileSync(join(OUT, `${name}.json`), `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  console.log(`  ✓ ${name}.json`)
}

const anon = client()
save('home', await anon('/home'))
save('categories', await anon('/categories'))
save('event-list', await anon('/events?limit=12'))
save('search-da-lat', await anon('/events?q=da%20lat'))
save('coupon-TICKETNOW88', await anon('/coupons/TICKETNOW88'))
const zones = await anon('/events/concert-dem-4-hen-giua-tinh-ha')
const seats = await anon('/events/anh-kim-reunion')
const listEv = await anon('/events/kich-hen-anh-o-ben-song')
save('event-zones', zones)
save('event-seats', seats)
save('event-list-layout', listEv)
save('map-zones', await anon(`/maps/${zones.map}`))
save('map-seats', await anon(`/maps/${seats.map}`))
save('availability-seats', await anon(`/events/${seats.slug}/availability?show=${seats.shows[0].id}`))
save('availability-zones', await anon(`/events/${zones.slug}/availability?show=${zones.shows[0].id}`))

// --- Dashboard Ban tổ chức: tạo tạm dữ liệu thật rồi xoá
const stamp = Date.now().toString(36)
const org = client()
const admin = client()
const buyer = client()
await org('/auth/register', { method: 'POST', body: { name: 'BTC Fixture', identifier: `fixture-${stamp}@ticketnhip.vn`, password: 'Matkhau-123' } })
await org('/organizer/register', { method: 'POST', body: { orgName: 'Công ty Fixture', phone: '0912000999', description: '' } })
const created = await org('/organizer/events', {
  method: 'POST',
  body: {
    title: 'Đêm Nhạc Fixture', category: 'nhac-song', city: 'Hà Nội', venue: 'Nhà hát Lớn', address: '',
    date: '2026-12-30', startTime: '19:30', endTime: '22:00',
    description: 'Sự kiện tạm dùng để chụp dữ liệu cho test giao diện.',
    tiers: [{ name: 'Vé thường', price: 300000, quantity: 100, perks: '' }, { name: 'VIP', price: 900000, quantity: 20, perks: '' }],
  },
})
await admin('/auth/login', { method: 'POST', body: { identifier: 'admin@ticketnhip.vn', password: 'admin123456' } })
await admin(`/admin/events/${created.event.id}/review`, { method: 'POST', body: { decision: 'approve' } })
await buyer('/auth/login', { method: 'POST', body: { identifier: 'khach3@demo.ticketnhip.vn', password: 'demo123456' } })
await buyer('/orders', {
  method: 'POST',
  body: { slug: created.event.slug, items: [{ tierId: 've-2', qty: 1 }], method: 'qr', coupon: 'TICKETNOW88',
          buyer: { name: 'Lê Thu Hà', email: 'khach3@demo.ticketnhip.vn', phone: '0900000003' } },
})
save('org-me', await org('/organizer/me'))
save('org-orders', await org('/organizer/orders?pageSize=5'))
save('org-reports', await org('/organizer/reports?groupBy=day'))
save('admin-overview', await admin('/admin/overview'))
save('org-event-public', await anon(`/events/${created.event.slug}`))
console.log(`\nĐã tạo tạm sự kiện #${created.event.id} (${created.event.slug}) — hãy xoá bằng:`)
console.log(`  DELETE FROM orders WHERE event_id=${created.event.id}; DELETE FROM users WHERE email='fixture-${stamp}@ticketnhip.vn';`)
