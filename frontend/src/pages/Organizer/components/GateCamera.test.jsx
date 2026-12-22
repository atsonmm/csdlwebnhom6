import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import GateCamera from './GateCamera'

const h = vi.hoisted(() => ({ instances: [], hasCamera: true, hasFlash: true, cameras: [{ id: 'back', label: 'Sau' }], startError: null }))

vi.mock('qr-scanner', () => ({
  default: class FakeScanner {
    static hasCamera = () => Promise.resolve(h.hasCamera)
    static listCameras = () => Promise.resolve(h.cameras)
    constructor(video, onDecode, options) {
      this.video = video
      this.onDecode = onDecode
      this.options = options
      this.flash = false
      this.start = vi.fn(() => (h.startError ? Promise.reject(h.startError) : Promise.resolve()))
      this.pause = vi.fn()
      this.destroy = vi.fn()
      this.hasFlash = vi.fn(() => Promise.resolve(h.hasFlash))
      this.isFlashOn = () => this.flash
      this.toggleFlash = vi.fn(async () => { this.flash = !this.flash })
      this.setCamera = vi.fn(() => Promise.resolve())
      h.instances.push(this)
    }
  },
}))

beforeEach(() => {
  h.instances.length = 0
  h.hasCamera = true
  h.hasFlash = true
  h.cameras = [{ id: 'back', label: 'Sau' }]
  h.startError = null
})

describe('GateCamera', () => {
  it('mặc định dùng camera sau và quét tối đa 8 lần/giây; mã đọc được gửi lên onCode', async () => {
    const onCode = vi.fn()
    render(<GateCamera onCode={onCode} />)
    await waitFor(() => expect(h.instances).toHaveLength(1))
    expect(h.instances[0].options).toMatchObject({ preferredCamera: 'environment', maxScansPerSecond: 8 })
    h.instances[0].onDecode({ data: 'K7QF-29XM' })
    expect(onCode).toHaveBeenCalledWith('K7QF-29XM')
  })

  it('máy có đèn pin: hiện nút và bật/tắt được; không có thì ẩn nút', async () => {
    render(<GateCamera onCode={() => {}} />)
    const btn = await screen.findByRole('button', { name: /Đèn pin/ })
    await userEvent.click(btn)
    expect(h.instances[0].toggleFlash).toHaveBeenCalledTimes(1)
    expect(btn).toHaveAttribute('aria-pressed', 'true')
  })

  it('không có đèn pin → không hiện nút Đèn pin', async () => {
    h.hasFlash = false
    render(<GateCamera onCode={() => {}} />)
    await waitFor(() => expect(h.instances[0].hasFlash).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('button', { name: /Đèn pin/ })).toBeNull())
  })

  it('từ 2 camera trở lên: có nút Đổi camera, bấm chuyển sang camera kế tiếp', async () => {
    h.cameras = [{ id: 'back', label: 'Sau' }, { id: 'front', label: 'Trước' }]
    render(<GateCamera onCode={() => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: /Đổi camera/ }))
    expect(h.instances[0].setCamera).toHaveBeenCalledWith('front')
  })

  it('một camera → ẩn nút Đổi camera', async () => {
    render(<GateCamera onCode={() => {}} />)
    await screen.findByRole('button', { name: /Đèn pin/ })
    expect(screen.queryByRole('button', { name: /Đổi camera/ })).toBeNull()
  })

  it('không có camera → báo thiết bị không có camera, hướng dẫn nhập mã', async () => {
    h.hasCamera = false
    render(<GateCamera onCode={() => {}} />)
    expect(await screen.findByText(/không có camera/i)).toBeInTheDocument()
    expect(screen.getByText(/nhập mã/i)).toBeInTheDocument()
  })

  it('bị từ chối quyền → hướng dẫn cho phép camera trong cài đặt trình duyệt', async () => {
    h.startError = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })
    render(<GateCamera onCode={() => {}} />)
    expect(await screen.findByText(/cho phép camera/i)).toBeInTheDocument()
  })

  it('paused → tạm dừng quét; rời trang → huỷ scanner', async () => {
    const { rerender, unmount } = render(<GateCamera onCode={() => {}} paused={false} />)
    await waitFor(() => expect(h.instances).toHaveLength(1))
    await screen.findByRole('button', { name: /Đèn pin/ })
    rerender(<GateCamera onCode={() => {}} paused />)
    await waitFor(() => expect(h.instances[0].pause).toHaveBeenCalled())
    unmount()
    expect(h.instances[0].destroy).toHaveBeenCalled()
  })
})

describe('GateCamera: khung chứa', () => {
  it('khi được đặt absolute (lấp đầy khung cha) thì không còn lớp relative xung đột làm khung co về 0 chiều cao', async () => {
    const { container } = render(<GateCamera onCode={() => {}} className="absolute inset-0" />)
    const root = container.firstElementChild
    expect(root.className).toMatch(/\babsolute\b/)
    expect(root.className).not.toMatch(/\brelative\b/)
    await waitFor(() => expect(h.instances).toHaveLength(1))
  })

  it('không đặt className thì tự là relative; lỗi camera ẩn khung ngắm', async () => {
    h.hasCamera = false
    const { container } = render(<GateCamera onCode={() => {}} />)
    expect(container.firstElementChild.className).toMatch(/\brelative\b/)
    await screen.findByText(/không có camera/i)
    expect(container.querySelector('.ring-2')).toBeNull()
  })
})