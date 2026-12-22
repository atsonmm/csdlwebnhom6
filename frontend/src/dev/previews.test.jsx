import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/context/AuthProvider'
import { OrdersProvider } from '@/context/OrdersProvider'
import { ToastProvider } from '@/components/common/Toast'
import { PREVIEWS } from './previews'

vi.mock('@/services/api', () => ({ api: vi.fn(async () => { throw new Error('offline') }) }))

describe('trang xem thử (dev)', () => {
  it('có đủ các màn hình cần đăng nhập và mỗi trang dựng được không lỗi', () => {
    expect(Object.keys(PREVIEWS)).toEqual(expect.arrayContaining(['tickets', 'checkout', 'gate', 'gate-green', 'gate-amber', 'gate-red', 'qr-sheet', 'manual-sheet']))
    for (const [name, Preview] of Object.entries(PREVIEWS)) {
      const { unmount } = render(
        <MemoryRouter>
          <ToastProvider>
            <AuthProvider>
              <OrdersProvider>
                <Preview />
              </OrdersProvider>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>,
      )
      unmount()
      expect(name).toBeTruthy()
    }
  })

  it('tuyến /__dev chỉ tồn tại ở chế độ dev và nạp động (không vào bản build)', () => {
    const src = readFileSync(join(process.cwd(), 'src/routes/AppRoutes.jsx'), 'utf8')
    expect(src).toMatch(/import\.meta\.env\.DEV/)
    expect(src).toMatch(/import\('@\/dev\/DevPreview'\)/)
  })
})