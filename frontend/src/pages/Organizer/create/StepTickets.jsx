import { Plus, Trash2 } from 'lucide-react'
import Button from '@/components/common/Button'
import MapPricing from '@/pages/Organizer/components/MapPricing'
import { MAX_TIERS, emptyTier } from './payload'
import { Card, ErrorBox, Field, inputCls } from './ui'

const today = () => new Date().toISOString().slice(0, 10)

/** Một thẻ loại vé: tên, giá, số lượng, tối đa mỗi đơn, quyền lợi. Hạng đã bán: khoá giá, không xoá, số lượng ≥ đã bán */
function TierCard({ i, t, error, onChange, onRemove, canRemove }) {
  const set = (k) => (e) => onChange({ ...t, [k]: e.target.value })
  const sold = t.sold > 0
  return (
    <li className="rounded-sm border border-line bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-[0.1em]">Loại vé {i + 1}{sold ? ` · đã bán ${t.sold}` : ''}</span>
        <button
          type="button"
          aria-label={`Xoá loại vé ${i + 1}`}
          disabled={!canRemove || sold}
          onClick={onRemove}
          className="grid size-11 place-items-center md:size-8 rounded-sm border border-line hover:border-danger hover:text-danger disabled:opacity-30"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_0.8fr_0.8fr]">
        <Field label={`Tên loại vé ${i + 1}`}>
          <input className={inputCls} value={t.name} onChange={set('name')} maxLength={60} placeholder="VIP / GA / Early bird" />
        </Field>
        <Field label="Giá (₫)">
          <input className={inputCls} inputMode="numeric" value={t.price} onChange={set('price')} maxLength={15} placeholder="500000" disabled={sold} />
        </Field>
        <Field label="Số lượng" hint={sold ? `đã bán ${t.sold}` : undefined}>
          <input className={inputCls} inputMode="numeric" value={t.quantity} onChange={set('quantity')} maxLength={15} placeholder="100" min={sold ? t.sold : undefined} />
        </Field>
        <Field label="Tối đa mỗi đơn">
          <input className={inputCls} inputMode="numeric" value={t.maxPerOrder} onChange={set('maxPerOrder')} maxLength={15} placeholder="10" />
        </Field>
        <Field label="Quyền lợi" className="sm:col-span-2 lg:col-span-4">
          <input className={inputCls} value={t.perks} onChange={set('perks')} maxLength={200} placeholder="Hàng ghế đầu, quà lưu niệm…" />
        </Field>
      </div>
      {error && <p data-error className="mt-2 text-xs font-semibold text-danger">{error}</p>}
    </li>
  )
}

/** Bước 2 — ngày giờ diễn + loại vé tự do (GA / VIP…) hoặc sơ đồ khu / ghế có sẵn của sàn */
export default function StepTickets({ d, set, errors, locked, soldGroups, onMaps }) {
  const field = (k) => (e) => set({ [k]: e.target.value })
  const setTier = (i) => (t) => set({ tiers: d.tiers.map((x, j) => (j === i ? t : x)) })
  const tierErrors = Object.entries(errors).filter(([k]) => k.startsWith('tier-'))

  return (
    <div className="space-y-6">
      <Card title="Ngày sự kiện">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Ngày diễn" required error={errors.date}>
            <input className={inputCls} type="date" min={locked ? undefined : today()} value={d.date} onChange={field('date')} disabled={locked} />
          </Field>
          <Field label="Bắt đầu" required>
            <input className={inputCls} type="time" value={d.startTime} onChange={field('startTime')} disabled={locked} />
          </Field>
          <Field label="Kết thúc" required error={errors.endTime}>
            <input className={inputCls} type="time" value={d.endTime} onChange={field('endTime')} disabled={locked} />
          </Field>
        </div>
      </Card>

      {errors.seating && <ErrorBox message={errors.seating} />}
      <MapPricing value={d.seating} onChange={(seating) => set({ seating })} locked={locked} soldGroups={soldGroups} onMaps={onMaps}>
        <Card
          title="Loại vé"
          aside={
            <Button variant="accent" size="sm" disabled={d.tiers.length >= MAX_TIERS} onClick={() => set({ tiers: [...d.tiers, emptyTier()] })}>
              <Plus className="size-4" /> Tạo loại vé mới
            </Button>
          }
        >
          <ul className="space-y-4">
            {d.tiers.map((t, i) => (
              <TierCard
                key={t.id || `moi-${i}`}
                i={i}
                t={t}
                error={errors[`tier-${i}`]}
                onChange={setTier(i)}
                canRemove={d.tiers.length > 1}
                onRemove={() => set({ tiers: d.tiers.filter((_, j) => j !== i) })}
              />
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            Tối đa {MAX_TIERS} loại vé · giá 10.000–100.000.000 ₫ · "Tối đa mỗi đơn" là số vé loại này một tài khoản mua được cho mỗi suất, cộng dồn mọi đơn (1–10); mỗi đơn chỉ một loại vé.
          </p>
          {tierErrors.length > 0 && <span className="sr-only">{tierErrors.length} loại vé chưa hợp lệ</span>}
        </Card>
      </MapPricing>
    </div>
  )
}
