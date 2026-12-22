import { useState } from 'react'
import CheckoutFrame from '@/components/booking/CheckoutFrame'
import ETicket from '@/components/booking/ETicket'
import TicketQrSheet from '@/components/booking/TicketQrSheet'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import CheckoutLayout from '@/components/layout/CheckoutLayout'
import GateScreen from '@/pages/Organizer/gate/GateScreen'
import ManualSheet from '@/pages/Organizer/gate/ManualSheet'
import ResultSheet from '@/pages/Organizer/gate/ResultSheet'
import { HOLD, ORDERS, SCANS, order } from './fixtures'

/** Trang xem thử (chỉ có ở chế độ dev): dựng các màn hình cần đăng nhập bằng dữ liệu mẫu để chụp / kiểm tra điện thoại */
const Tickets = () => (
  <Container className="space-y-7 py-8">
    {ORDERS.map((o) => (
      <ETicket key={o.id} order={o} />
    ))}
  </Container>
)

const Checkout = () => {
  const co = { hold: HOLD, status: 'ready', error: null, left: { minutes: 14, seconds: 32 }, guard: { open: false, busy: false, stay() {}, leave() {} } }
  const input = 'h-12 w-full rounded-sm border border-line bg-surface px-3'
  return (
    <CheckoutLayout>
      <CheckoutFrame co={co} step={3} action={<Button variant="accent" size="lg" className="w-full">Thanh toán 2.400.000 ₫</Button>}>
        <section className="rounded-sm border border-line bg-surface p-5">
          <h2 className="font-display text-2xl font-medium">Thông tin người nhận vé</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <input className={input} placeholder="Họ và tên" />
            <input className={input} placeholder="Số điện thoại" inputMode="tel" />
            <input className={`${input} sm:col-span-2`} placeholder="Email nhận vé" inputMode="email" />
          </div>
        </section>
      </CheckoutFrame>
    </CheckoutLayout>
  )
}

const Frame = ({ scan }) => (
  <div className="relative min-h-dvh bg-dark">
    <ResultSheet scan={scan} onDismiss={() => {}} autoDismissMs={1e9} />
  </div>
)

const QrSheet = () => {
  const [open, setOpen] = useState(true)
  const o = order()
  return open ? <TicketQrSheet ticket={o.tickets[0]} order={o} onClose={() => setOpen(false)} /> : <Button onClick={() => setOpen(true)}>Mở lại</Button>
}

export const PREVIEWS = {
  tickets: Tickets,
  checkout: Checkout,
  gate: () => <GateScreen exitTo="/" />,
  'gate-green': () => <Frame scan={SCANS.green} />,
  'gate-amber': () => <Frame scan={SCANS.amber} />,
  'gate-red': () => <Frame scan={SCANS.red} />,
  'qr-sheet': QrSheet,
  'manual-sheet': () => <div className="min-h-dvh bg-dark"><ManualSheet open onSubmit={() => {}} onClose={() => {}} /></div>,
}