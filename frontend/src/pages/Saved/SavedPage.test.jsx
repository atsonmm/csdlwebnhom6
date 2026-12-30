import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fixture } from '@/test/fixtures'
import { fakeApi, renderPage } from '@/test/renderApp'
import EventPage from '../Event/EventPage'
import SavedPage from './SavedPage'

vi.mock('@/services/api', () => ({ api: vi.fn() }))

const USER = { id: 1, name: 'Khách A', email: 'a@x.vn', phone: '', role: 'customer' }
const ZONES = fixture('event-zones')
const RAW = fixture('org-event-public')
// đặt giờ diễn ở tương lai: suất trong dữ liệu mẫu có ngày cố định
const LATER = new Date(Date.now() + 30 * 86_400_000).toISOString()
const ORG = { ...RAW, start: LATER, shows: [{ ...RAW.shows[0], start: LATER }], organizer: { ...RAW.organizer, id: 7 } }
const [CARD, WAITING] = ZONES.related
let me
let sent
let ids

/** api giả có ghi nhớ PUT / DELETE như máy chủ */
function serve(extra = {}) {
  const read = fakeApi({
    '/auth/me': () => ({ user: me }),
    '/orders': { orders: [] },
    '/saved/ids': () => structuredClone(ids),
    '/saved': { events: [CARD], reminders: [WAITING], organizers: [{ id: 7, orgName: 'Nhà hát Thử', logoUrl: null }] },
    [`/events/${ORG.slug}/availability*`]: { show: ORG.shows[0].id, tiers: ORG.tiers.map((t) => ({ id: t.id, remaining: 5 })) },
    [`/events/${ORG.slug}`]: { ...ORG, status: 'coming', soldOut: false, saleOpensAt: new Date(Date.now() + 864e5).toISOString() },
    ...extra,
  })
  api.mockImplementation((path, opts = {}) => {
    if (opts.method === 'PUT' || opts.method === 'DELETE') {
      sent.push(`${opts.method} ${path}`)
      return extra.write ? extra.write() : Promise.resolve({ on: opts.method === 'PUT' })
    }
    return read(path, opts)
  })
}
beforeEach(() => {
  me = USER
  sent = []
  ids = { events: [], reminders: [], organizers: [] }
  api.mockReset()
  serve()
})
const openEvent = () => renderPage(<EventPage />, { path: '/su-kien/:slug', route: `/su-kien/${ORG.slug}` })

test('the three buttons on the event page are stored on the server', async () => {
  openEvent()
  await userEvent.click(await screen.findByRole('button', { name: 'Lưu' }))
  expect(await screen.findByRole('button', { name: 'Đã lưu' })).toHaveAttribute('aria-pressed', 'true')
  await userEvent.click(screen.getByRole('button', { name: 'Nhắc tôi khi mở bán' }))
  expect(await screen.findByRole('button', { name: 'Đã bật nhắc mở bán' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Theo dõi' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Đang theo dõi' }))
  expect(await screen.findByRole('button', { name: 'Theo dõi' })).toBeInTheDocument()
  const org = `/saved/organizers/${ORG.organizer.id}`
  expect(sent).toEqual([`PUT /saved/events/${ORG.slug}`, `PUT /saved/reminders/${ORG.slug}`, `PUT ${org}`, `DELETE ${org}`])
})

test('what was saved earlier is shown when the page is opened again', async () => {
  ids = { events: [ORG.slug], reminders: [ORG.slug], organizers: [ORG.organizer.id] }
  openEvent()
  expect(await screen.findByRole('button', { name: 'Đã lưu' })).toBeInTheDocument()
  expect(await screen.findByRole('button', { name: 'Đã bật nhắc mở bán' })).toBeInTheDocument()
  expect(await screen.findByRole('button', { name: 'Đang theo dõi' })).toBeInTheDocument()
})

test('when the server refuses, the button stays off and the reason is shown', async () => {
  serve({ write: () => Promise.reject(new Error('Hãy thêm email ở Trang cá nhân để nhận lời nhắc')) })
  openEvent()
  await userEvent.click(await screen.findByRole('button', { name: 'Nhắc tôi khi mở bán' }))
  expect(await screen.findByText('Hãy thêm email ở Trang cá nhân để nhận lời nhắc')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Nhắc tôi khi mở bán' })).toBeInTheDocument()
})

test('a visitor is asked to sign in and nothing is sent', async () => {
  me = null
  openEvent()
  await userEvent.click(await screen.findByRole('button', { name: 'Lưu' }))
  expect(await screen.findByRole('dialog')).toBeInTheDocument()
  expect(sent).toEqual([])
})

test('the saved page lists everything and items can be removed', async () => {
  renderPage(<SavedPage />)
  expect(await screen.findByRole('region', { name: 'Sự kiện đã lưu' })).toHaveTextContent(CARD.title)
  expect(screen.getByRole('region', { name: 'Đang chờ mở bán' })).toHaveTextContent('a@x.vn')
  expect(screen.getByRole('link', { name: 'Nhà hát Thử' })).toHaveAttribute('href', '/ban-to-chuc/ho-so/7')
  await userEvent.click(screen.getByRole('button', { name: `Bỏ lưu: ${CARD.title}` }))
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Sự kiện đã lưu' })).toBeNull())
  await userEvent.click(screen.getByRole('button', { name: `Tắt nhắc: ${WAITING.title}` }))
  await userEvent.click(screen.getByRole('button', { name: 'Bỏ theo dõi: Nhà hát Thử' }))
  expect(await screen.findByText('Bạn chưa lưu gì.')).toBeInTheDocument()
  expect(sent).toEqual([`DELETE /saved/events/${CARD.slug}`, `DELETE /saved/reminders/${WAITING.slug}`, 'DELETE /saved/organizers/7'])
})
