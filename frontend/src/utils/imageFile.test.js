import { afterEach, expect, test, vi } from 'vitest'
import { blockStrayDrops, fileFrom, prepareImage } from './imageFile'

const file = (type, size = 10) => new File([new Uint8Array(size)], 'a', { type })
const bitmap = (width, height) => vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width, height, close: vi.fn() })))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('sai loại hoặc hỏng thì báo rõ', async () => {
  await expect(prepareImage(file('application/pdf'))).rejects.toThrow('Chỉ nhận ảnh')
  await expect(prepareImage(file('image/svg+xml'))).rejects.toThrow('Chỉ nhận ảnh')
  vi.stubGlobal('createImageBitmap', vi.fn(() => Promise.reject(new Error('x'))))
  await expect(prepareImage(file('image/png'))).rejects.toThrow('Không đọc được ảnh')
})

test('ảnh vừa thì giữ nguyên, ảnh nặng thì thu nhỏ thành JPG', async () => {
  bitmap(800, 600)
  const ok = file('image/png')
  expect(await prepareImage(ok)).toBe(ok)
  bitmap(6000, 3000)
  const sizes = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: vi.fn(), drawImage: vi.fn() })
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (cb) {
    sizes.push([this.width, this.height])
    cb(new Blob([new Uint8Array(this.width > 2000 ? 3 * 1024 * 1024 : 1000)], { type: 'image/jpeg' }))
  })
  const small = await prepareImage(file('image/png', 3 * 1024 * 1024))
  expect(small.type).toBe('image/jpeg')
  expect(sizes).toEqual([[2400, 1200], [1600, 800]])
})

test('dán từ Word (có chữ) không bị hiểu là ảnh', () => {
  const f = file('image/png')
  expect(fileFrom({ files: [f], getData: () => '' })).toBe(f)
  expect(fileFrom({ files: [f], getData: () => 'chữ' })).toBe(null)
})

test('thả tệp ra ngoài không làm trình duyệt rời trang; kéo chữ thì bình thường', () => {
  const box = document.createElement('div')
  blockStrayDrops(box)
  const drop = (types) => {
    const e = new Event('drop', { cancelable: true })
    e.dataTransfer = { types }
    box.dispatchEvent(e)
    return e.defaultPrevented
  }
  expect(drop(['Files'])).toBe(true)
  expect(drop(['text/plain'])).toBe(false)
})
