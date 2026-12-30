import { useState } from 'react'
import { Search } from 'lucide-react'
import { useApiQuery } from '@/hooks/useOrgOrders'
import { formatVND } from '@/utils/format'
import { normalizeVi } from '@/utils/utils'
import { STATUS } from '@/utils/status'
import { Panel, Stamp } from '@/components/common/widgets'
import Button from '@/components/common/Button'

const TITLE = { open: 'Sự kiện đang mở bán', closed: 'Sự kiện đã đóng đơn' }
const EMPTY = { open: 'Chưa có sự kiện nào đang mở bán.', closed: 'Chưa có sự kiện nào đã đóng đơn.' }

/** Quản trị · Sự kiện: danh sách "Đang mở bán" (group=open) hoặc "Đã đóng đơn" (group=closed) — GET /admin/events */
export default function AdminEventList({ group, onPreview, refresh = 0 }) {
  const [query, setQuery] = useState('')
  const { data, error, loading, reload } = useApiQuery('/admin/events', { group, refresh })
  const q = normalizeVi(query)
  const list = (data?.events || []).filter((e) => !q || normalizeVi(`${e.title} ${e.orgName || ''} ${e.city}`).includes(q))

  return (
    <Panel title={`${TITLE[group]}${data ? ` (${data.events.length})` : ''}`}>
      <label className="relative mb-3 block">
        <span className="sr-only">Tìm sự kiện</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo tên sự kiện, Ban tổ chức, thành phố…"
          className="h-11 w-full rounded-sm border border-line bg-white pl-10 pr-3 text-sm outline-none focus:border-accent"
        />
      </label>
      {error ? (
        <div className="space-y-3 text-center">
          <p className="text-sm font-semibold text-danger">{error}</p>
          <Button variant="light" size="sm" onClick={reload}>Thử lại</Button>
        </div>
      ) : !data && loading ? (
        <p className="py-8 text-center text-sm text-muted">Đang tải…</p>
      ) : !list.length ? (
        <p className="rounded-sm border border-dashed border-line py-8 text-center text-sm text-muted">{q ? 'Không có sự kiện khớp tìm kiếm.' : EMPTY[group]}</p>
      ) : (
        <ul aria-label={TITLE[group]} className="divide-y-2 divide-ink/10 border-y border-line">
          {list.map((e) => {
            const st = STATUS[e.phase] || { label: e.phase, tone: 'muted' }
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-4">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="truncate font-semibold">{e.title}</p>
                  <p className="text-xs text-muted">
                    {e.orgName || 'Sàn tự bán'} · {e.city} · {e.date ? new Date(e.date).toLocaleDateString('vi-VN') : '—'} {e.startTime || ''} · {e.sold}/{e.capacity} vé · {formatVND(e.revenue)}
                  </p>
                </div>
                <Stamp tone={st.tone}>{st.label}</Stamp>
                <button type="button" onClick={() => onPreview(e.id)} className="press rounded-sm border border-line bg-surface px-3 py-1.5 text-sm font-bold">
                  Xem hồ sơ
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
