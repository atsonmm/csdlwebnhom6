import { useState } from 'react'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'
import MapPricing, { missingPrice, pricesBody, resetVenueMapsCache } from './MapPricing'

vi.mock('@/services/api', () => ({ api: vi.fn(), upload: vi.fn() }))

const g = (id, label, capacity) => ({ id, label, color: '#f00', capacity, maxPerOrder: 4, perks: '' })
const SPEC = { version: 3, name: 'Sân khấu của tôi', height: 500, groups: [{ label: 'FANZONE' }, { label: 'VIP' }], decor: [],
  zones: [{ label: 'A', group: 0, kind: 'standing', points: [[0, 0], [100, 0], [100, 100]], capacity: 1200 },
    { label: 'Khối 1', group: 1, kind: 'seated', points: null, seating: { x: 500, y: 300, rows: 2, seatsPerRow: 5 } }] }
const MINE = { id: 'btc7-1', kind: 'mixed', name: 'Sân khấu của tôi', capacity: 1210, imageUrl: null,
  groups: [g('fanzone', 'FANZONE', 1200), g('vip', 'VIP', 10)], spec: SPEC, events: 0, locked: false, mine: true }
const LOCKED = { ...MINE, id: 'btc7-9', name: 'Sơ đồ đã bán', events: 2, locked: true }
const SEATS = { ...MINE, id: 'btc7-5', kind: 'seats', name: 'Nhà hát chỗ ngồi', capacity: 22, groups: [g('vip', 'VIP', 22)] }
const VECTOR_MAP = {
  id: 'btc7-1', kind: 'mixed', name: 'Sân khấu của tôi', format: 'vector', viewBox: '0 0 1000 500', decor: [], rowLabels: [],
  groups: { fanzone: { label: 'FANZONE', color: '#f00' }, vip: { label: 'VIP', color: '#0f0' } },
  zones: [{ id: 'a', label: 'A', group: 'fanzone', cap: 1200, kind: 'standing', text: ['A'], shape: { type: 'poly', points: '0,0 100,0 100,100', lx: 66, ly: 33 } },
    { id: 'khoi-1', label: 'Khối 1', group: 'vip', cap: 10, kind: 'seated', text: ['Khối 1'], shape: { type: 'poly', points: '450,290 550,290 550,330 450,330', lx: 500, ly: 310, seatR: 5.6 } }],
  seats: [{ id: 'khoi-1-A1', x: 460, y: 300, row: 'A', num: 1, section: 'khoi-1', group: 'vip', label: 'Khối 1 · Hàng A · Ghế 1' }],
}
let calls

function setup(maps = [MINE, LOCKED, SEATS]) {
  calls = []
  resetVenueMapsCache()
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/organizer/venue-maps': { maps },
    '/organizer/venue-maps/btc7-9/duplicate': (path, opts) => {
      calls.push(['dup', 'btc7-9', opts.method])
      return { map: { ...LOCKED, id: 'btc7-10', name: 'Sơ đồ đã bán (bản sao)', spec: { ...SPEC, name: 'Sơ đồ đã bán (bản sao)' }, events: 0, locked: false } }
    },
    '/maps/btc7-1': VECTOR_MAP,
    '/maps/btc7-5': { ...VECTOR_MAP, id: 'btc7-5', kind: 'seats', name: 'Nhà hát chỗ ngồi' },
    '/maps/btc7-9': VECTOR_MAP,
    '/maps/btc7-10': VECTOR_MAP,
    '/maps/arena': fixture('map-zones'),
  }))
}

beforeEach(() => setup())

function Harness({ initial, ...props }) {
  const [v, setV] = useState(initial)
  return (
    <>
      <MapPricing value={v} onChange={setV} {...props}>
        <p>Khung loại vé</p>
      </MapPricing>
      <output data-testid="value">{JSON.stringify(v)}</output>
    </>
  )
}

test('layouts: "Loại vé" or "Sơ đồ chỗ"', () => {
  renderPage(<Harness initial={{ layout: 'list', mapId: null, prices: {} }} />)
  expect(screen.getByText('Khung loại vé')).toBeInTheDocument()
  expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Loại vé', 'Sơ đồ chỗ'])
})

test('"Sơ đồ chỗ" lists all my maps; the event layout follows the chosen map (mixed / seats)', async () => {
  renderPage(<Harness initial={{ layout: 'list', mapId: null, prices: {} }} />)
  await userEvent.click(await screen.findByRole('tab', { name: 'Sơ đồ chỗ' }))
  const select = await screen.findByRole('combobox', { name: 'Sơ đồ của tôi' })
  expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual([
    'Sân khấu của tôi · khu đứng + chỗ ngồi · 1.210 chỗ',
    'Sơ đồ đã bán · khu đứng + chỗ ngồi · 1.210 chỗ · đang dùng cho 2 sự kiện',
    'Nhà hát chỗ ngồi · chỗ ngồi · 22 chỗ',
  ])
  expect(screen.getByTestId('value')).toHaveTextContent('"layout":"mixed","mapId":"btc7-1"')
  expect(await screen.findByRole('group', { name: 'Sơ đồ Sân khấu của tôi' })).toBeInTheDocument() // xem trước sơ đồ vector
  await userEvent.type(screen.getByLabelText('Giá nhóm FANZONE'), '2500000')
  expect(screen.getByTestId('value')).toHaveTextContent('"fanzone":"2500000"')
  await userEvent.selectOptions(select, 'btc7-5')
  expect(screen.getByTestId('value')).toHaveTextContent('"layout":"seats","mapId":"btc7-5","prices":{}')
})

test('no map yet → invitation; "Tự dựng sơ đồ mới" opens the builder', async () => {
  setup([])
  renderPage(<Harness initial={{ layout: 'mixed', mapId: null, prices: {} }} />)
  expect(await screen.findByText(/Bạn chưa có sơ đồ nào/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /Tự dựng sơ đồ mới/ }))
  expect(await screen.findByRole('dialog', { name: 'Trình dựng sơ đồ' })).toBeInTheDocument()
})

test('locked map: "Nhân bản để sửa" duplicates, selects the copy and opens the builder', async () => {
  renderPage(<Harness initial={{ layout: 'mixed', mapId: 'btc7-9', prices: {} }} />)
  expect(await screen.findByText(/Sơ đồ này đang được sự kiện dùng/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Sửa sơ đồ/ })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /Nhân bản để sửa/ }))
  await waitFor(() => expect(calls).toEqual([['dup', 'btc7-9', 'POST']]))
  expect(await screen.findByRole('dialog', { name: 'Trình dựng sơ đồ' })).toBeInTheDocument()
  expect(screen.getByLabelText('Tên sơ đồ')).toHaveValue('Sơ đồ đã bán (bản sao)')
  expect(screen.getByTestId('value')).toHaveTextContent('"mapId":"btc7-10"')
})

test('unlocked own map can be edited in the builder', async () => {
  renderPage(<Harness initial={{ layout: 'mixed', mapId: 'btc7-1', prices: {} }} />)
  await userEvent.click(await screen.findByRole('button', { name: /Sửa sơ đồ/ }))
  expect(await screen.findByRole('dialog', { name: 'Trình dựng sơ đồ' })).toBeInTheDocument()
  expect(screen.getByLabelText('Tên sơ đồ')).toHaveValue('Sân khấu của tôi')
})

test('locked (approved) event hides the layout switch and locks sold groups', async () => {
  renderPage(<Harness initial={{ layout: 'mixed', mapId: 'btc7-1', prices: { fanzone: '1', vip: '2' } }} locked soldGroups={new Set(['fanzone'])} />)
  expect(await screen.findByLabelText('Giá nhóm FANZONE')).toBeDisabled()
  expect(screen.getByLabelText('Giá nhóm VIP')).toBeEnabled()
  expect(screen.getByRole('combobox', { name: 'Sơ đồ của tôi' })).toBeDisabled()
  expect(screen.queryByRole('tablist')).toBeNull()
  expect(screen.queryByRole('button', { name: /Tự dựng sơ đồ mới/ })).toBeNull()
})

test('missingPrice names every group without a valid price; pricesBody converts to numbers', () => {
  expect(missingPrice(MINE, { fanzone: '2.500.000' })).toBe('Nhập giá cho nhóm VIP (10.000–100.000.000 ₫)')
  expect(missingPrice(MINE, { fanzone: '20000', vip: '50000' })).toBe('')
  expect(pricesBody({ fanzone: '2.500.000' })).toEqual({ fanzone: 2500000 })
})
