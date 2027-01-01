import { useEffect, useState } from 'react'
import { Loader2, Ticket } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/context/AuthProvider'
import LoginGate from '@/components/auth/LoginGate'
import ETicket from '@/components/booking/ETicket'
import PendingOrders from '@/components/booking/PendingOrders'
import { useOrders } from '@/context/OrdersProvider'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import AccountLayout from '@/components/layout/AccountLayout'
import Tabs from '@/components/common/Tabs'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/utils'
import { isOver } from '@/utils/eventFormat'
import { usePageTitle } from '@/hooks/usePageTitle'

const STATUSES = [
  { id: 'all', label: 'Tất cả' },
  { id: 'paid', label: 'Thành công' },
  { id: 'cancelled', label: 'Đã huỷ' },
]
const TABS = [
  { id: 'upcoming', label: 'Sắp diễn ra' },
  { id: 'past', label: 'Đã kết thúc' },
]
const EMPTY = { upcoming: 'Chưa có vé nào', past: 'Chưa có sự kiện đã qua' }

/** Trang /ve-cua-toi — vé điện tử của tài khoản đang đăng nhập (lấy từ máy chủ) */
export default function MyTicketsPage() {
  const { t: tr } = useTranslation()
  usePageTitle(tr('Vé của tôi'))
  const { user, ready } = useAuth()
  const { orders, loading, failed, reload } = useOrders()
  const [status, setStatus] = useState('all')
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

  // Đơn đang giữ chỗ nằm ở khối PendingOrders, không có trong orders (máy chủ chỉ trả đơn đã thanh toán hoặc đã hoàn / huỷ)
  const hasStatus = (o, id) => id === 'all' || (o.status === 'paid') === (id === 'paid')
  const inTab = (o, id) => isOver(o) === (id === 'past')
  const shown = orders.filter((o) => hasStatus(o, status))
  const list = shown.filter((o) => inTab(o, tab))
  const tabs = TABS.map((x) => ({ ...x, count: loading ? null : shown.filter((o) => inTab(o, x.id)).length }))
  const validTickets = orders.filter((o) => hasStatus(o, 'paid') && inTab(o, 'upcoming')).reduce((n, o) => n + (o.tickets?.length || 0), 0)

  return (
    <AccountLayout title={tr('Vé của tôi')}>
      <PendingOrders onExpire={reload} />
      <div role="group" aria-label={tr('Trạng thái đơn')} className="grid grid-cols-3 gap-2 sm:gap-3">
        {STATUSES.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={status === s.id}
            onClick={() => setStatus(s.id)}
            className={cn(
              'h-11 rounded-full border text-sm font-semibold transition-colors',
              status === s.id ? 'border-accent bg-accent text-white' : 'border-line bg-surface text-muted hover:border-ink hover:text-ink',
            )}
          >
            {tr(s.label)}
          </button>
        ))}
      </div>
      <Tabs items={tabs} value={tab} onChange={setTab} label={tr('Lọc vé')} className="mb-6 mt-5 justify-center" />
      {!loading && validTickets > 0 && <p className="mb-4 text-sm text-muted">{tr('Vé còn hiệu lực')}: <b className="text-ink">{validTickets}</b></p>}
      {loading ? (
        <div className="grid place-items-center py-16">
          <Loader2 className="size-8 animate-spin text-muted" />
        </div>
      ) : failed && !orders.length ? (
        <div role="alert" className="rounded-sm border border-danger bg-danger/10 p-8 text-center">
          <p className="font-semibold text-danger">{tr('Không tải được vé của bạn')}</p>
          <p className="mt-1 text-sm">{tr('Vé vẫn còn trong tài khoản. Kiểm tra mạng rồi thử lại.')}</p>
          <Button variant="light" className="mt-4" onClick={reload}>{tr('Thử lại')}</Button>
        </div>
      ) : list.length ? (
        <div key={status + tab} className="animate-pop space-y-7">
          {list.map((o) => (
            <ETicket key={o.id} order={o} />
          ))}
        </div>
      ) : (
        <div className="rounded-sm border border-dashed border-line bg-surface/60 p-10 text-center">
          <Ticket className="mx-auto size-10 text-muted" />
          <p className="mt-3 font-display text-2xl font-medium">{tr(status === 'cancelled' ? 'Không có đơn nào bị huỷ' : EMPTY[tab])}</p>
          <p className="mt-1 text-sm text-muted">{tr('Vé bạn mua sẽ xuất hiện ở đây kèm mã QR để check-in.')}</p>
          <Button as={Link} to="/" variant="accent" className="mt-5">
            {tr('Khám phá sự kiện')}
          </Button>
        </div>
      )}
    </AccountLayout>
  )
}
