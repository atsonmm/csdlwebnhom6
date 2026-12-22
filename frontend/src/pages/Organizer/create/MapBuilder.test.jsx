import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { api, upload } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import MapBuilder from './MapBuilder'

vi.mock('@/services/api', () => ({ api: vi.fn(), upload: vi.fn() }))

const IMG = '/api/uploads/' + 'a'.repeat(32) + '.png'
let calls

// jsdom không tính hình học SVG → toạ độ màn hình = toạ độ sơ đồ
beforeAll(() => {
  const proto = window.SVGSVGElement?.prototype || window.SVGElement.prototype
  proto.createSVGPoint = () => ({ x: 0, y: 0, matrixTransform() { return { x: this.x, y: this.y } } })
  proto.getScreenCTM = () => ({ inverse: () => ({}) })
  window.Element.prototype.setPointerCapture = () => {}
  window.Element.prototype.releasePointerCapture = () => {}
  window.Element.prototype.hasPointerCapture = () => false
})

beforeEach(() => {
  calls = []
  api.mockReset()
  upload.mockReset()
  upload.mockResolvedValue({ url: IMG })
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/orders': { orders: [] },
    '/organizer/venue-maps': (path, opts) => {
      calls.push([opts.method, opts.body])
      return { map: { id: 'btc7-1', kind: 'mixed', name: opts.body.name } }
    },
    '/organizer/venue-maps/btc7-2': (path, opts) => {
      calls.push([opts.method, opts.body])
      return { map: { id: 'btc7-2', kind: 'mixed', name: opts.body.name } }
    },
  }))
})

const canvas = () => screen.getByRole('application', { name: 'Khung vẽ sơ đồ' })
const background = () => canvas().querySelector('rect')
const at = (x, y) => ({ clientX: x, clientY: y, button: 0, pointerId: 1 })

function open(props = {}) {
  const onSaved = vi.fn()
  renderPage(<MapBuilder onClose={() => {}} onSaved={onSaved} {...props} />)
  return onSaved
}

test('place a seat block, change rows, save → spec v3 with a seated zone', async () => {
  const onSaved = open()
  expect(screen.getByRole('dialog', { name: 'Trình dựng sơ đồ' })).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Tên sơ đồ'), 'Nhà hát Thử')
  await userEvent.click(screen.getByRole('button', { name: 'Đặt khối ghế' }))
  fireEvent.pointerDown(background(), at(500, 300))
  expect(await screen.findByText('Khối ghế · 50 ghế')).toBeInTheDocument()
  const rows = screen.getByLabelText('Số hàng')
  fireEvent.change(rows, { target: { value: '3' } })
  expect(screen.getByText('Khối ghế · 30 ghế')).toBeInTheDocument()
  expect(canvas().querySelectorAll('circle[r="5.6"]')).toHaveLength(30) // 30 ghế bán kính 0,4 × 14
  await userEvent.click(screen.getByRole('button', { name: /Lưu sơ đồ/ }))
  await waitFor(() => expect(onSaved).toHaveBeenCalled())
  const [method, body] = calls[0]
  expect(method).toBe('POST')
  expect(body).toMatchObject({ version: 3, name: 'Nhà hát Thử', height: 700, groups: [{ label: 'VIP' }, { label: 'Thường' }] })
  expect(body.decor[0]).toMatchObject({ kind: 'stage', label: 'SÂN KHẤU' })
  expect(body.zones).toEqual([
    expect.objectContaining({ label: 'Khối ghế', kind: 'seated', group: 0, points: null, seating: expect.objectContaining({ x: 500, y: 300, rows: 3, seatsPerRow: 10, curve: 0 }) }),
  ])
})

test('draw a standing rectangle; capacity follows the area and can be typed', async () => {
  open()
  await userEvent.type(screen.getByLabelText('Tên sơ đồ'), 'Sân khấu Thử')
  await userEvent.click(screen.getByRole('button', { name: 'Khu đứng chữ nhật' }))
  fireEvent.pointerDown(background(), at(100, 100))
  fireEvent.pointerMove(canvas(), at(300, 250))
  fireEvent.pointerUp(canvas(), at(300, 250))
  expect(await screen.findByText('Khu đứng', { selector: 'h3' })).toBeInTheDocument()
  const cap = screen.getByLabelText('Sức chứa')
  expect(cap).toHaveValue(1000) // 200 × 150 / 30
  fireEvent.change(cap, { target: { value: '800' } })
  await userEvent.click(screen.getByRole('button', { name: /Lưu sơ đồ/ }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0][1].zones).toEqual([{ label: 'Khu đứng', group: 0, kind: 'standing', points: [[100, 100], [300, 100], [300, 250], [100, 250]], capacity: 800 }])
})

test('polygon tool: click points, click the first point again to close', async () => {
  open()
  await userEvent.click(screen.getByRole('button', { name: 'Vẽ khu đứng (đa giác)' }))
  for (const [x, y] of [[100, 400], [300, 400], [200, 550]]) fireEvent.pointerDown(background(), at(x, y))
  fireEvent.pointerDown(background(), at(102, 402)) // gần đỉnh đầu → khép hình
  expect(await screen.findByText(/0 ghế · 500 chỗ đứng/)).toBeInTheDocument()
})

test('seat editing: click a seat → removed (aisle), again → wheelchair; Ctrl+Z undoes', async () => {
  open()
  await userEvent.type(screen.getByLabelText('Tên sơ đồ'), 'Ghế Thử')
  await userEvent.click(screen.getByRole('button', { name: 'Đặt khối ghế' }))
  fireEvent.pointerDown(background(), at(500, 300))
  fireEvent.change(await screen.findByLabelText('Số hàng'), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText('Ghế mỗi hàng'), { target: { value: '3' } })
  await userEvent.click(screen.getByLabelText(/Sửa từng ghế/))
  const seat = () => within(canvas()).getByText('Hàng A · Ghế 1', { selector: 'title' }).parentElement
  fireEvent.pointerDown(seat(), at(486, 300))
  expect(screen.getByText('Khối ghế · 2 ghế')).toBeInTheDocument()
  expect(screen.getByText(/Đã bỏ 1 ghế · 0 ghế xe lăn/)).toBeInTheDocument()
  fireEvent.pointerDown(within(canvas()).getByText('Hàng A · Ghế 1 · đã bỏ', { selector: 'title' }).parentElement, at(486, 300))
  expect(screen.getByText(/Đã bỏ 0 ghế · 1 ghế xe lăn/)).toBeInTheDocument()
  fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
  expect(screen.getByText(/Đã bỏ 1 ghế · 0 ghế xe lăn/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /Lưu sơ đồ/ }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0][1].zones[0].seating).toMatchObject({ rows: 1, seatsPerRow: 3, removed: ['A1'], accessible: [] })
})

test('editing an existing map sends PUT; client and server errors are shown', async () => {
  const spec = { version: 3, name: 'Sơ đồ cũ', height: 600, groups: [{ label: 'GA', color: '#00ff00', maxPerOrder: 10 }], decor: [],
    zones: [{ label: 'GA 1', group: 0, kind: 'standing', points: [[0, 0], [100, 0], [100, 100]], capacity: 50 }] }
  open({ initial: spec, mapId: 'btc7-2' })
  await userEvent.clear(screen.getByLabelText('Tên sơ đồ'))
  await userEvent.click(screen.getByRole('button', { name: /Lưu sơ đồ/ }))
  expect(await screen.findByText('Vui lòng nhập tên sơ đồ (2–60 ký tự)')).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Tên sơ đồ'), 'Sơ đồ mới')
  await userEvent.click(screen.getByRole('button', { name: /Lưu sơ đồ/ }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0][0]).toBe('PUT')
  expect(calls[0][1].zones[0]).toMatchObject({ label: 'GA 1', capacity: 50 })

  api.mockImplementation(fakeApi({ '/auth/me': { user: null }, '/organizer/venue-maps/btc7-2': () => Promise.reject(new Error('Khu “GA 1”: hình nằm ngoài khung sơ đồ')) }))
  await userEvent.click(screen.getByRole('button', { name: /Lưu sơ đồ/ }))
  expect(await screen.findByText('Khu “GA 1”: hình nằm ngoài khung sơ đồ')).toBeInTheDocument()
})

test('background picture upload', async () => {
  open()
  const input = document.querySelector('input[type="file"]')
  await userEvent.upload(input, new File(['x'], 'so-do.png', { type: 'image/png' }))
  await waitFor(() => expect(upload).toHaveBeenCalledWith('/organizer/upload?kind=map', expect.any(File)))
  expect(await screen.findByText(/Độ rõ ảnh nền/)).toBeInTheDocument()
  expect(canvas().querySelector('image')).toHaveAttribute('href', IMG)
  await userEvent.click(screen.getByLabelText('Hiện ảnh nền cho người mua'))
  await userEvent.type(screen.getByLabelText('Tên sơ đồ'), 'Có ảnh nền')
  await userEvent.click(screen.getByRole('button', { name: 'Khu đứng chữ nhật' }))
  fireEvent.pointerDown(background(), at(100, 100))
  fireEvent.pointerMove(canvas(), at(300, 250))
  fireEvent.pointerUp(canvas(), at(300, 250))
  await userEvent.click(screen.getByRole('button', { name: /Lưu sơ đồ/ }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0][1]).toMatchObject({ imageUrl: IMG, showImage: true, imageOpacity: 0.35 })
})

test('price group: age limit, perks and policy are saved', async () => {
  open()
  await userEvent.type(screen.getByLabelText('Tên sơ đồ'), 'Có độ tuổi')
  await userEvent.click(screen.getByRole('button', { name: 'Khu đứng chữ nhật' }))
  fireEvent.pointerDown(background(), at(100, 100))
  fireEvent.pointerMove(canvas(), at(300, 250))
  fireEvent.pointerUp(canvas(), at(300, 250))
  const toggles = screen.getAllByRole('button', { name: /Độ tuổi · quyền lợi · chính sách/ })
  await userEvent.click(toggles[0])
  await userEvent.type(screen.getByLabelText('Độ tuổi tối thiểu hạng VIP'), '18')
  await userEvent.type(screen.getByLabelText('Quyền lợi hạng VIP'), 'Quà tặng')
  await userEvent.type(screen.getByLabelText('Chính sách hạng VIP'), 'Không hoàn vé')
  fireEvent.change(screen.getByRole('combobox', { name: 'Hạng giá' }), { target: { value: '0' } })
  await userEvent.click(screen.getByRole('button', { name: /Lưu sơ đồ/ }))
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0][1].groups[0]).toMatchObject({ label: 'VIP', minAge: 18, perks: 'Quà tặng', policy: 'Không hoàn vé' })
  expect(calls[0][1].groups[1]).toMatchObject({ minAge: null, policy: '' })
})
