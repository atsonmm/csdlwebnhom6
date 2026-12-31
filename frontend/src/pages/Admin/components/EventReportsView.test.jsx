import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { useApiQuery } from '@/hooks/useOrgOrders'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import EventReportsView from './EventReportsView'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const ITEM = {
  eventId: 9, title: 'Đêm nhạc lạ', status: 'approved', orgName: 'Công ty Lạ', upTo: 5,
  reports: [{ id: 5, reason: 'scam', detail: 'Bán vé giả', createdAt: '2026-12-30T10:00:00+07:00', reporterName: 'An', reporterEmail: 'an@x.vn' }],
}
let events
const resolve = vi.fn()

beforeEach(() => {
  events = [ITEM]
  resolve.mockReset()
  resolve.mockImplementation(() => { events = []; return { resolved: 1 } })
  api.mockReset()
  api.mockImplementation(fakeApi({
    '/auth/me': { user: null },
    '/admin/event-reports/9/resolve': (_p, opts) => resolve(opts.body),
    '/admin/event-reports*': () => ({ events, openCount: events.length }),
  }))
})

function Page({ onPreview }) {
  return <EventReportsView query={useApiQuery('/admin/event-reports', {})} onPreview={onPreview} />
}

test('shows why an event was reported, opens it, and resolving empties the list', async () => {
  const onPreview = vi.fn()
  renderPage(<Page onPreview={onPreview} />)
  expect(await screen.findByText('Lừa đảo hoặc vé giả')).toBeInTheDocument()
  expect(screen.getByText('Bán vé giả')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Xem sự kiện' }))
  expect(onPreview).toHaveBeenCalledWith(9)
  await userEvent.click(screen.getByRole('button', { name: 'Đã xử lý' }))
  expect(resolve).toHaveBeenCalledWith({ upTo: 5 })
  await waitFor(() => expect(screen.getByText('Không có báo cáo nào chờ xử lý.')).toBeInTheDocument())
})
