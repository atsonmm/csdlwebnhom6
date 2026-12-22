import { screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { api } from '@/services/api'
import { fakeApi, renderPage } from '@/test/renderApp'
import GateView from './GateView'

vi.mock('@/services/api', () => ({ api: vi.fn() }))
vi.mock('./QrScanner', () => ({ default: () => <div data-testid="camera" /> }))

const media = (matches) => (query) => ({ matches, media: query, addEventListener() {}, removeEventListener() {} })

afterEach(() => {
  delete window.matchMedia
})

function open() {
  api.mockImplementation(fakeApi({ '/auth/me': { user: { id: 7, name: 'BTC', role: 'organizer' } }, '/orders': { orders: [] } }))
  return renderPage(<GateView />, { path: '/', route: '/', also: [['/ban-to-chuc/soat-ve', <div>MAN HINH SOAT VE</div>]] })
}

test('phone / narrow screen: the gate tab sends staff to the full-screen scanner', async () => {
  window.matchMedia = media(false)
  open()
  expect(await screen.findByText('MAN HINH SOAT VE')).toBeInTheDocument()
})

test('desktop (≥ 1024px): keeps the two-column desk and offers a link to full screen', () => {
  window.matchMedia = media(true)
  open()
  expect(screen.getByRole('heading', { name: 'Soát vé' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Toàn màn hình' })).toHaveAttribute('href', '/ban-to-chuc/soat-ve')
})