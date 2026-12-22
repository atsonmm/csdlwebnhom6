import { useEffect, useState } from 'react'
import { Loader2, Ticket } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/context/AuthProvider'
import LoginGate from '@/components/auth/LoginGate'
import ETicket from '@/components/booking/ETicket'
import { useOrders } from '@/context/OrdersProvider'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import Tabs from '@/components/common/Tabs'
import { useTranslation } from 'react-i18next'

const TABS = [
  { id: 'upcoming', label: 'Sắp diễn ra' },
  { id: 'past', label: 'Đã qua' },
  { id: 'cancelled', label: 'Đã huỷ' },
]
const EMPTY = { upcoming: 'Chưa có vé nào', past: 'Chưa có sự kiện đã qua', cancelled: 'Không có đơn nào bị huỷ' }

/** Trang /ve-cua-toi — vé điện tử của tài khoản đang đăng nhập (lấy từ máy chủ) */
export default function MyTicketsPage() {
  const { t: tr } = useTranslation()
  const { user, ready } = useAuth()
  const { orders, loading, reload } = useOrders()
  const [tab, setTab] = useState('upcoming')

  // Mở trang và mỗi lần quay lại tab trình duyệt → tải lại (vé vừa được soát, đơn bị hoàn…)
  useEffect(() => {
    reload()
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [reload])

  if (!ready) {
    return (
      <Container className="grid place-items-center py-20">
        <Loader2 className="size-8 animate-spin text-muted" />
      </Container>
    )
  }

  if (!user) {
    return (
      <Container className="py-12">
        <LoginGate title={tr('Đăng nhập để xem vé')} desc={tr('Toàn bộ vé điện tử bạn đã mua được lưu trong tài khoản.')} />
      </Container>
    )
  }

  const now = Date.now()
  // Hai tab đầu chỉ có đơn còn hiệu lực; đơn bị hoàn / huỷ (vd. Ban tổ chức huỷ sự kiện) gom vào tab "Đã huỷ"
  const inTab = (o, id) => {
    if (id === 'cancelled') return o.status !== 'paid'
    if (o.status !== 'paid') return false
    const t = new Date(o.start).getTime()
    return id === 'upcoming' ? t >= now : t < now
  }
  const list = orders.filter((o) => inTab(o, tab))
  const tabs = TABS.map((x) => ({ ...x, count: loading ? null : orders.filter((o) => inTab(o, x.id)).length }))
  const validTickets = orders.filter((o) => inTab(o, 'upcoming')).reduce((n, o) => n + (o.tickets?.length || 0), 0)

  return (
    <Container className="py-10 md:py-14">
      <h1 className="font-display text-5xl font-medium tracking-tight md:text-6xl">{tr('Vé của tôi')}</h1>
      <p className="mt-3 text-muted">
        {user.name}
        {!loading && ` · ${validTickets} ${tr('vé')}`}
      </p>
      <Tabs items={tabs} value={tab} onChange={setTab} label={tr('Lọc vé')} className="mb-8 mt-8" />
      {loading ? (
        <div className="grid place-items-center py-16">
          <Loader2 className="size-8 animate-spin text-muted" />
        </div>
      ) : list.length ? (
        <div key={tab} className="animate-pop space-y-7">
          {list.map((o) => (
            <ETicket key={o.id} order={o} />
          ))}
        </div>
      ) : (
        <div className="rounded-sm border border-dashed border-line bg-surface/60 p-10 text-center">
          <Ticket className="mx-auto size-10 text-muted" />
          <p className="mt-3 font-display text-2xl font-medium">{tr(EMPTY[tab])}</p>
          <p className="mt-1 text-sm text-muted">{tr('Vé bạn mua sẽ xuất hiện ở đây kèm mã QR để check-in.')}</p>
          <Button as={Link} to="/" variant="accent" className="mt-5">
            {tr('Khám phá sự kiện')}
          </Button>
        </div>
      )}
    </Container>
  )
}
