import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import LeaveOrderDialog from '@/components/booking/LeaveOrderDialog'
import { LEAVE_BACK, useLeaveGuard } from './useLeaveGuard'

function Harness({ enabled = true, onConfirm = vi.fn(), onBack }) {
  const guard = useLeaveGuard({ enabled, onConfirm, onBack })
  return (
    <div>
      <a href="/ve-cua-toi">Vé của tôi</a>
      <a href="https://other.example/x" onClick={(e) => e.preventDefault()}>Trang ngoài</a>
      <a href="/ve-cua-toi" target="_blank" onClick={(e) => e.preventDefault()}>Tab mới</a>
      <span data-testid="open">{String(guard.open)}</span>
      <button onClick={guard.stay}>stay</button>
      <button onClick={guard.leave}>leave</button>
      <button onClick={() => guard.request('/su-kien/x/dat-ve')}>request</button>
    </div>
  )
}

const isOpen = () => screen.getByTestId('open').textContent === 'true'

test('clicking an internal link is held back and asks first; the URL does not change', async () => {
  render(<Harness />)
  const before = window.location.href
  await userEvent.click(screen.getByText('Vé của tôi'))
  expect(isOpen()).toBe(true)
  expect(window.location.href).toBe(before)
})

test('stay closes the question and keeps guarding', async () => {
  render(<Harness />)
  await userEvent.click(screen.getByText('Vé của tôi'))
  await userEvent.click(screen.getByText('stay'))
  expect(isOpen()).toBe(false)
  await userEvent.click(screen.getByText('Vé của tôi'))
  expect(isOpen()).toBe(true)
})

test('leave calls onConfirm once with the wanted path, then closes', async () => {
  const onConfirm = vi.fn().mockResolvedValue()
  render(<Harness onConfirm={onConfirm} />)
  await userEvent.click(screen.getByText('Vé của tôi'))
  await userEvent.click(screen.getByText('leave'))
  await waitFor(() => expect(isOpen()).toBe(false))
  expect(onConfirm).toHaveBeenCalledTimes(1)
  expect(onConfirm).toHaveBeenCalledWith('/ve-cua-toi')
})

test('request(target) opens the question for a programmatic exit such as "Chọn lại vé"', async () => {
  const onConfirm = vi.fn()
  render(<Harness onConfirm={onConfirm} />)
  await userEvent.click(screen.getByText('request'))
  expect(isOpen()).toBe(true)
  await userEvent.click(screen.getByText('leave'))
  expect(onConfirm).toHaveBeenCalledWith('/su-kien/x/dat-ve')
})

test('the browser Back button is caught: dialog opens and the target is BACK', async () => {
  const onConfirm = vi.fn()
  render(<Harness onConfirm={onConfirm} />)
  act(() => {
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  expect(isOpen()).toBe(true)
  await userEvent.click(screen.getByText('leave'))
  expect(onConfirm).toHaveBeenCalledWith(LEAVE_BACK)
})

test('external links, new-tab links and modified clicks are not blocked', async () => {
  render(<Harness />)
  await userEvent.click(screen.getByText('Trang ngoài'))
  await userEvent.click(screen.getByText('Tab mới'))
  fireEvent.click(screen.getByText('Vé của tôi'), { ctrlKey: true })
  expect(isOpen()).toBe(false)
})

test('enabled=false guards nothing (after a successful payment the buyer may go anywhere)', async () => {
  render(<Harness enabled={false} />)
  await userEvent.click(screen.getByText('Vé của tôi'))
  act(() => {
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  expect(isOpen()).toBe(false)
  const unload = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(unload)
  expect(unload.defaultPrevented).toBe(false)
})

test('closing the tab asks the browser for its own confirmation while guarded', () => {
  render(<Harness />)
  const unload = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(unload)
  expect(unload.defaultPrevented).toBe(true)
})

test('dialog shows the Ticketbox-style question with both buttons wired', async () => {
  const onStay = vi.fn()
  const onLeave = vi.fn()
  render(<LeaveOrderDialog open onStay={onStay} onLeave={onLeave} />)
  expect(screen.getByRole('dialog', { name: 'Hủy đơn hàng?' })).toBeInTheDocument()
  expect(screen.getByText('Bạn có chắc chắn muốn tiếp tục?')).toBeInTheDocument()
  expect(screen.getByText(/mất vị trí/i)).toBeInTheDocument()
  expect(screen.getByText(/đã thanh toán thành công cũng có thể bị huỷ/i)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ở lại' }))
  await userEvent.click(screen.getByRole('button', { name: 'Hủy đơn' }))
  expect(onStay).toHaveBeenCalledTimes(1)
  expect(onLeave).toHaveBeenCalledTimes(1)
})

test('dialog renders nothing when closed, and disables both buttons while the hold is being released', () => {
  const { rerender } = render(<LeaveOrderDialog open={false} onStay={() => {}} onLeave={() => {}} />)
  expect(screen.queryByRole('dialog')).toBeNull()
  rerender(<LeaveOrderDialog open busy onStay={() => {}} onLeave={() => {}} />)
  expect(screen.getByRole('button', { name: 'Hủy đơn' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Ở lại' })).toBeDisabled()
})

test('with onBack, the browser Back button runs it INSTEAD of the dialog (a step inside the flow) and keeps guarding', async () => {
  const onBack = vi.fn()
  render(<Harness onBack={onBack} />)
  act(() => {
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  expect(onBack).toHaveBeenCalledTimes(1)
  expect(isOpen()).toBe(false)
  act(() => {
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  expect(onBack).toHaveBeenCalledTimes(2) // lần Back sau vẫn bị bắt
  await userEvent.click(screen.getByText('Vé của tôi')) // còn liên kết rời hẳn khỏi luồng thì vẫn hỏi "Hủy đơn hàng?"
  expect(isOpen()).toBe(true)
})
