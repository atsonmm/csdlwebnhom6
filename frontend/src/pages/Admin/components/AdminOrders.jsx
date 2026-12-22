import { useEffect, useMemo, useState } from 'react'
import { api } from '@/services/api'
import OrdersView from '@/pages/Organizer/components/OrdersView'

const select = 'h-10 rounded-sm border border-line bg-surface px-3 text-sm outline-none lg:max-w-xs focus:border-accent'

/** Sổ đơn toàn sàn: dùng lại OrdersView của Ban tổ chức với /admin/orders + lọc theo Ban tổ chức */
export default function AdminOrders({ initialQuery = '', children }) {
  const [orgs, setOrgs] = useState([])
  const [organizerId, setOrganizerId] = useState('')

  useEffect(() => {
    api('/admin/organizers')
      .then((d) => setOrgs(d.organizers))
      .catch(() => {})
  }, [])

  const extraFilters = useMemo(() => ({ organizerId }), [organizerId])

  return (
    <OrdersView scope="admin" extraFilters={extraFilters} initialQuery={initialQuery}>
      <select aria-label="Ban tổ chức" value={organizerId} onChange={(e) => setOrganizerId(e.target.value)} className={select}>
        <option value="">Mọi ban tổ chức</option>
        {orgs.map((o) => (
          <option key={o.userId} value={String(o.userId)}>
            {o.orgName}
          </option>
        ))}
      </select>
      {children}
    </OrdersView>
  )
}
