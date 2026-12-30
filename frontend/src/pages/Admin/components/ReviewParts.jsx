import { useEffect, useState } from 'react'
import { AlertTriangle, Check, X } from 'lucide-react'
import { formatVND } from '@/utils/format'
import { cn } from '@/utils/utils'
import Button from '@/components/common/Button'
import { Stamp } from '@/components/common/widgets'
import { MapPreview } from '@/pages/Organizer/components/MapPricing'

const fmt = (iso) => (iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—')

/** Lý do trả lại nhanh theo từng mục của checklist (mục ✗ được tick sẵn) */
export const REJECT_REASONS = {
  media: 'Thiếu poster hoặc banner',
  description: 'Mô tả sự kiện còn sơ sài, cần bổ sung',
  schedule: 'Thời gian suất diễn / đóng bán vé chưa hợp lệ',
  pricing: 'Giá vé chưa hợp lý, kiểm tra hạng vé 0 ₫',
  capacity: 'Sức chứa không khớp sơ đồ hoặc bằng 0',
  bank: 'Chưa điền tài khoản nhận tiền',
  terms: 'Thiếu điều khoản sự kiện',
  duplicate: 'Trùng với sự kiện đã có trên sàn',
}
export const MAX_REASON = 300

const ICON = {
  pass: { Icon: Check, cls: 'bg-ok/15 text-ok', label: 'Đạt' },
  warn: { Icon: AlertTriangle, cls: 'bg-[#d9a400]/20 text-[#7a5a00]', label: 'Cần lưu ý' },
  fail: { Icon: X, cls: 'bg-danger/15 text-danger', label: 'Không đạt' },
}

/** Bảng kiểm tra tự động: icon ✓ / ⚠ / ✗ + ghi chú; mục trùng sự kiện kèm link mở tab mới */
export function Checklist({ items, duplicates }) {
  return (
    <section aria-label="Bảng kiểm tra tự động" className="rounded-sm border border-line bg-surface">
      <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Kiểm tra tự động</h2>
      <ul className="divide-y divide-ink/[0.07]">
        {items.map((it) => {
          const { Icon, cls, label } = ICON[it.status] || ICON.warn
          return (
            <li key={it.key} className="flex gap-3 px-4 py-2.5">
              <span role="img" aria-label={label} className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full', cls)}>
                <Icon className="size-3" strokeWidth={3} />
              </span>
              <div className="min-w-0 text-sm">
                <p className="font-semibold">{it.label}</p>
                <p className="text-xs text-muted">{it.note}</p>
                {it.key === 'duplicate' && duplicates?.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs">
                    {duplicates.map((d) => (
                      <li key={d.id}>
                        <a href={`/quan-tri?xem=${d.id}`} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
                          #{d.id} {d.title}
                        </a>{' '}
                        <span className="text-muted">({d.status === 'approved' ? 'đã duyệt' : 'chờ duyệt'})</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function OrganizerCard({ org, stats }) {
  if (!org) return <p className="rounded-sm border border-line bg-surface px-4 py-3 text-sm text-muted">Sự kiện do sàn tự bán, không có Ban tổ chức.</p>
  return (
    <section aria-label="Hồ sơ Ban tổ chức" className="rounded-sm border border-line bg-surface px-4 py-3 text-sm">
      <div className="flex items-start gap-2">
        <h2 className="flex-1 font-semibold">{org.orgName}</h2>
        {stats && <Stamp tone={stats.locked ? 'tomato' : 'forest'}>{stats.locked ? 'Bị khoá' : 'Hoạt động'}</Stamp>}
      </div>
      <p className="mt-1 text-xs text-muted">
        {org.code} · {org.email} · {org.phone}
      </p>
      {stats && (
        <>
          {stats.locked && stats.lockedReason && <p className="mt-1 text-xs font-semibold text-danger">Lý do khoá: {stats.lockedReason}</p>}
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            <dt className="text-muted">Tham gia</dt>
            <dd className="text-right font-semibold">{fmt(stats.joinedAt)}</dd>
            <dt className="text-muted">Sự kiện đã tổ chức</dt>
            <dd className="text-right font-semibold tabular-nums">
              {stats.approved}/{stats.events}
            </dd>
            <dt className="text-muted">Số lần bị trả lại</dt>
            <dd className={cn('text-right font-semibold tabular-nums', stats.rejections > 0 && 'text-danger')}>{stats.rejections}</dd>
            <dt className="text-muted">Tổng vé đã bán</dt>
            <dd className="text-right font-semibold tabular-nums">{stats.ticketsSold.toLocaleString('vi-VN')}</dd>
          </dl>
        </>
      )}
    </section>
  )
}

export function PreviousRejection({ prev }) {
  if (!prev) return null
  return (
    <div role="note" className="rounded-sm border border-danger bg-danger/10 px-4 py-3 text-sm">
      <p className="text-xs font-semibold tracking-[0.08em] text-danger uppercase">Đã từng bị trả lại{prev.at ? ` · ${fmt(prev.at)}` : ''}</p>
      <p className="mt-1 font-semibold">{prev.reason || 'Không ghi lý do'}</p>
      <p className="mt-1 text-xs text-muted">Đối chiếu xem Ban tổ chức đã sửa chưa trước khi duyệt.</p>
    </div>
  )
}

function Modal({ label, onClose, busy, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, busy])
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-ink/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={label} className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-sm border border-line bg-surface p-6">
        {children}
      </div>
    </div>
  )
}

/** Duyệt khi checklist còn mục ✗: liệt kê lỗi, bắt xác nhận */
export function ApproveWarnDialog({ fails, busy, onConfirm, onClose }) {
  return (
    <Modal label="Xác nhận duyệt dù còn mục lỗi" onClose={onClose} busy={busy}>
      <h2 className="font-display text-2xl font-medium">Còn {fails.length} mục chưa đạt</h2>
      <ul className="space-y-1.5 text-sm">
        {fails.map((f) => (
          <li key={f.key} className="flex gap-2">
            <X className="mt-0.5 size-4 shrink-0 text-danger" />
            <span>
              <b>{f.label}</b>: {f.note}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">Duyệt sẽ đưa sự kiện lên trang chủ ngay. Bạn vẫn muốn duyệt?</p>
      <div className="flex justify-end gap-3">
        <Button variant="light" disabled={busy} onClick={onClose}>
          Quay lại
        </Button>
        <Button variant="accent" disabled={busy} onClick={onConfirm}>
          {busy ? 'Đang duyệt…' : 'Vẫn duyệt'}
        </Button>
      </div>
    </Modal>
  )
}

/** Trả lại: chọn nhanh lý do phổ biến (mục ✗ tick sẵn) + ghi chú thêm; tổng ≤ 300 ký tự */
export function RejectDialog({ checklist, busy, onConfirm, onClose }) {
  const [picked, setPicked] = useState(() => new Set(checklist.filter((i) => i.status === 'fail').map((i) => i.key)))
  const [extra, setExtra] = useState('')
  const toggle = (k) =>
    setPicked((s) => {
      const n = new Set(s)
      n.has(k) ? n.delete(k) : n.add(k)
      return n
    })
  const text = [...Object.keys(REJECT_REASONS).filter((k) => picked.has(k)).map((k) => REJECT_REASONS[k]), extra.trim()].filter(Boolean).join('; ')
  const tooLong = text.length > MAX_REASON
  return (
    <Modal label="Trả lại hồ sơ" onClose={onClose} busy={busy}>
      <h2 className="font-display text-2xl font-medium">Trả lại cho Ban tổ chức</h2>
      <fieldset className="space-y-1.5">
        <legend className="mb-1 text-xs font-semibold tracking-[0.08em] text-muted uppercase">Lý do thường gặp</legend>
        {Object.entries(REJECT_REASONS).map(([k, v]) => (
          <label key={k} className="flex cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" checked={picked.has(k)} onChange={() => toggle(k)} className="mt-1 size-4 accent-[#1f4d3a]" />
            <span>
              {v}
              {checklist.find((i) => i.key === k)?.status === 'fail' && <span className="ml-1 text-xs font-semibold text-danger">· đang ✗</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <label className="block">
        <span className="mb-1.5 block text-sm font-bold">Ghi chú thêm</span>
        <textarea
          value={extra}
          onChange={(e) => setExtra(e.target.value)}
          rows={3}
          className="w-full rounded-sm border border-line bg-white p-3 text-sm outline-none focus:border-accent"
          placeholder="Giải thích cụ thể để BTC sửa nhanh…"
        />
      </label>
      <p className={cn('text-xs', tooLong ? 'font-semibold text-danger' : 'text-muted')}>
        Nội dung gửi BTC ({text.length}/{MAX_REASON}): {text || '—'}
      </p>
      <div className="flex justify-end gap-3">
        <Button variant="light" disabled={busy} onClick={onClose}>
          Huỷ
        </Button>
        <Button variant="danger" disabled={busy || !text || tooLong} onClick={() => onConfirm(text)}>
          {busy ? 'Đang gửi…' : 'Xác nhận trả lại'}
        </Button>
      </div>
    </Modal>
  )
}

function Block({ title, children }) {
  return (
    <section className="rounded-sm border border-line bg-surface">
      <h3 className="border-b border-line px-4 py-2.5 text-sm font-semibold">{title}</h3>
      <div className="px-4 py-3 text-sm">{children}</div>
    </section>
  )
}

const KIND = { consent: 'Tick đồng ý', text: 'Nhập chữ', choice: 'Chọn một', multi: 'Chọn nhiều' }

/** Tab "Hồ sơ chi tiết": mọi dữ liệu BTC đã nhập, dạng bảng */
export function DetailTab({ d, prices }) {
  const rows = [
    ['Hình thức', d.isOnline ? 'Trực tuyến' : 'Tại địa điểm'],
    ['Địa điểm', d.venue],
    ['Tỉnh / thành', d.province || d.city],
    ['Phường / xã', d.ward],
    ['Số nhà, đường', d.street || d.address],
    ['Người dẫn / nghệ sĩ', d.hostName],
    ['Email liên hệ', d.contactEmail],
    ['Thể loại', d.category],
    ['Bắt đầu bán vé', d.saleStart ? fmt(d.saleStart) : 'Ngay khi duyệt'],
    ['Đóng bán vé', d.saleEnd ? fmt(d.saleEnd) : 'Khi suất cuối bắt đầu'],
  ]
  return (
    <div className="space-y-4">
      <Block title="Hình ảnh">
        <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
          {[
            ['Poster', d.posterUrl, 'aspect-[3/4]'],
            ['Banner', d.bannerUrl, 'aspect-[16/9]'],
          ].map(([name, url, ratio]) => (
            <figure key={name} className={name === 'Poster' ? '' : 'min-w-0'}>
              {url ? <img src={url} alt={name} className={cn('w-full rounded-sm border border-line object-cover', ratio)} /> : <p className={cn('grid place-items-center rounded-sm border border-dashed border-danger text-xs font-semibold text-danger', ratio)}>Thiếu {name.toLowerCase()}</p>}
              <figcaption className="mt-1 text-xs text-muted">{name}</figcaption>
            </figure>
          ))}
        </div>
      </Block>
      <Block title="Thông tin chung">
        <dl className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1.5">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="font-medium">{v || '—'}</dd>
            </div>
          ))}
        </dl>
      </Block>
      {d.introImages?.length > 0 && (
        <Block title={`Ảnh giới thiệu (${d.introImages.length})`}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {d.introImages.map((u, i) => (
              <img key={u} src={u} alt={`Ảnh giới thiệu ${i + 1}`} className="aspect-video w-full rounded-sm border border-line object-cover" />
            ))}
          </div>
        </Block>
      )}
      <Block title={`Suất diễn (${d.shows.length})`}>
        <table className="w-full text-left">
          <thead className="text-xs text-muted">
            <tr>
              <th className="pb-1 font-semibold">Bắt đầu</th>
              <th className="pb-1 font-semibold">Kết thúc</th>
            </tr>
          </thead>
          <tbody>
            {d.shows.map((s) => (
              <tr key={s.id} className="border-t border-ink/[0.07]">
                <td className="py-1.5 tabular-nums">{fmt(s.startsAt)}</td>
                <td className="py-1.5 tabular-nums">{s.endTime}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Block>
      <Block title={`Hạng vé (${d.tiers.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-left">
            <thead className="text-xs text-muted">
              <tr>
                <th className="pb-1 font-semibold">Hạng</th>
                <th className="pb-1 text-right font-semibold">Giá</th>
                <th className="pb-1 text-right font-semibold">Số vé</th>
                <th className="pb-1 text-right font-semibold">Tối đa/đơn</th>
                <th className="pb-1 pl-4 font-semibold">Quyền lợi</th>
              </tr>
            </thead>
            <tbody>
              {d.tiers.map((t) => (
                <tr key={t.id} className="border-t border-ink/[0.07] align-top">
                  <td className="py-1.5 font-semibold">{t.name}</td>
                  <td className={cn('py-1.5 text-right tabular-nums', t.price <= 0 && 'font-semibold text-danger')}>{formatVND(t.price)}</td>
                  <td className="py-1.5 text-right tabular-nums">{t.capacity.toLocaleString('vi-VN')}</td>
                  <td className="py-1.5 text-right tabular-nums">{t.maxPerOrder}</td>
                  <td className="py-1.5 pl-4 text-xs text-ink-2">{t.perks || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">Tổng phát hành: {d.tiers.reduce((n, t) => n + t.capacity, 0).toLocaleString('vi-VN')} vé</p>
      </Block>
      {d.map && (
        <Block title="Sơ đồ chỗ">
          <p>
            <b>{d.map.name}</b> · {d.map.standing} chỗ đứng · {d.map.seats} ghế ngồi (tổng {d.map.standing + d.map.seats})
          </p>
          {d.map.id && <div className="mt-3"><MapPreview mapId={d.map.id} prices={prices || {}} /></div>}
          {d.map.imageUrl && <img src={d.map.imageUrl} alt={`Sơ đồ ${d.map.name}`} className="mt-2 max-h-64 rounded-sm border border-line" />}
        </Block>
      )}
      {d.organizerForm && (
        <Block title="Ban tổ chức đã khai & thông tin nhận tiền">
          <div className="flex gap-3">
            {d.organizerForm.logoUrl && <img src={d.organizerForm.logoUrl} alt="Logo Ban tổ chức" className="size-16 shrink-0 rounded-sm border border-line object-cover" />}
            <dl className="grid min-w-0 flex-1 grid-cols-[140px_1fr] gap-x-4 gap-y-1.5">
              {[
                ['Tên Ban tổ chức', d.organizerForm.orgName],
                ['Điện thoại', d.organizerForm.phone],
                ['Giới thiệu', d.organizerForm.description],
                ['Ngân hàng', d.organizerForm.bankName],
                ['Số tài khoản', d.organizerForm.bankAccountNumber],
                ['Chủ tài khoản', d.organizerForm.bankAccountHolder],
                ['Chi nhánh', d.organizerForm.bankBranch],
              ].map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted">{k}</dt>
                  <dd className={cn('font-medium', !v && 'text-danger')}>{v || 'Chưa điền'}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Block>
      )}
      <Block title="Mô tả">
        {d.description.length ? d.description.map((p, i) => <p key={i} className="mb-2 whitespace-pre-line last:mb-0">{p}</p>) : <p className="text-danger">Chưa có mô tả</p>}
        {d.hostBio && <p className="mt-2 whitespace-pre-line text-xs text-ink-2">Giới thiệu người dẫn: {d.hostBio}</p>}
        {d.notes.length > 0 && (
          <ul className="mt-2 list-disc pl-5 text-xs text-ink-2">
            {d.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        )}
      </Block>
      <Block title="Điều khoản">{d.terms ? <p className="whitespace-pre-line">{d.terms}</p> : <p className="text-danger">Chưa có điều khoản</p>}</Block>
      <Block title={`Câu hỏi cho người mua (${d.questions.length})`}>
        {d.questions.length ? (
          <ul className="space-y-1.5">
            {d.questions.map((q) => (
              <li key={q.id}>
                {q.label} <span className="text-xs text-muted">· {KIND[q.kind] || q.kind}{q.required ? ' · bắt buộc' : ''}{q.options?.length ? ` · ${q.options.join(' / ')}` : ''}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">Không có câu hỏi.</p>
        )}
      </Block>
    </div>
  )
}
