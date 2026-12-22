import { useCallback, useEffect, useState } from 'react'
import { removeDraft, useDraftState } from '@/hooks/useDraftState'
import { Copy, Pencil, Plus } from 'lucide-react'
import { api } from '@/services/api'
import { forgetMap } from '@/hooks/useMap'
import { formatVND } from '@/utils/format'
import { cn } from '@/utils/utils'
import { Panel, Toggle } from '@/components/common/widgets'
import Button from '@/components/common/Button'
import MapBuilder from '@/pages/Organizer/create/MapBuilder'
import { MapPreview, MapView } from './MapView'

export { MapPreview, MapView }

// Kiểu bán: danh sách loại vé, hoặc theo SƠ ĐỒ (layout của sự kiện = loại sơ đồ: zones | seats | mixed)
export const LAYOUTS = [
  { id: 'list', label: 'Loại vé' },
  { id: 'map', label: 'Sơ đồ chỗ' }, // khu đứng (chọn số lượng) và/hoặc khu ngồi (chọn ghế) trên cùng sơ đồ
]
const KIND_LABEL = { zones: 'khu đứng', seats: 'chỗ ngồi', mixed: 'khu đứng + chỗ ngồi' }

const inputCls = 'h-10 w-full rounded-sm border border-line bg-white px-3 text-sm outline-none transition focus:border-accent disabled:bg-bg'
const toInt = (v) => Number(String(v ?? '').replace(/\D/g, '')) || 0
const NOOP_SET = new Set()

/* GET /organizer/venue-maps → { maps (của tôi + sơ đồ catalog mà sự kiện cũ đang dùng) }; cache cả phiên */
let cache = null
export function resetVenueMapsCache() {
  cache = null
}
function useVenueMaps() {
  const [state, setState] = useState({ data: cache, error: '' })
  const reload = useCallback(
    () =>
      api('/organizer/venue-maps')
        .then((d) => {
          cache = d
          setState({ data: d, error: '' })
        })
        .catch((err) => setState({ data: null, error: err.message })),
    [],
  )
  useEffect(() => {
    if (!cache) reload()
  }, [reload])
  return { maps: state.data?.maps ?? null, error: state.error, reload }
}

/** Nhóm thiếu giá hợp lệ (10.000–100.000.000) → câu lỗi "Nhập giá cho nhóm …", hợp lệ → '' */
export function missingPrice(map, prices) {
  const bad = (map?.groups || []).filter((g) => {
    const p = toInt(prices[g.id])
    return p < 10000 || p > 100000000
  })
  return bad.length ? `Nhập giá cho nhóm ${bad.map((g) => g.label).join(', ')} (10.000–100.000.000 ₫)` : ''
}

/** prices ở dạng số để gửi API */
export const pricesBody = (prices) => Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, toInt(v)]))

const optionLabel = (m) =>
  `${m.name} · ${KIND_LABEL[m.kind] || ''} · ${m.capacity.toLocaleString('vi-VN')} chỗ${m.events ? ` · đang dùng cho ${m.events} sự kiện` : ''}${m.mine ? '' : ' · mẫu của sàn'}`
const isVector = (m) => m?.spec?.version === 3

/**
 * Chọn kiểu bán vé (loại vé / sơ đồ khu / sơ đồ ghế) + sơ đồ CỦA BTC + giá từng nhóm (Task F2/F4, migration 0012).
 * value = { layout, mapId, prices, perks }; perks = {mã nhóm: quyền lợi riêng của sự kiện} (thiếu → quyền lợi trong sơ đồ); locked: sự kiện đã duyệt → không đổi kiểu / sơ đồ;
 * soldGroups: Set mã nhóm đã có người mua → khoá ô giá. children = phần "Loại vé" (hiện khi layout = list).
 */
export default function MapPricing({ value, onChange, locked = false, soldGroups = NOOP_SET, onMaps, children }) {
  const { maps, error, reload } = useVenueMaps()
  // { kind, initial, mapId } — nhớ qua lần tải lại trang để trình tạo sơ đồ đang mở không bị đóng
  const builderDraft = useDraftState('map-builder', null, { session: true })
  const builder = builderDraft.value
  const setBuilder = (b) => {
    if (!b && builder) removeDraft(`map-form:v3:${builder.mapId ?? 'new'}`, true) // đóng / lưu xong → bỏ nội dung dở
    builderDraft.set(b)
  }
  const [dupError, setDupError] = useState('')
  const { layout, mapId, prices } = value
  const perks = value.perks || {}

  useEffect(() => {
    if (maps) onMaps?.(maps)
  }, [maps]) // eslint-disable-line react-hooks/exhaustive-deps

  const options = maps || []
  const map = (maps || []).find((m) => m.id === mapId)
  const mode = layout === 'list' ? 'list' : 'map'

  const setLayout = (l) => {
    if (l === mode) return
    if (l === 'list') return onChange({ layout: 'list', mapId: null, prices: {}, perks: {} })
    const first = (maps || []).find((m) => m.mine)
    onChange({ layout: first?.kind ?? 'mixed', mapId: first?.id ?? null, prices: {}, perks: {} })
  }
  const setMap = (id) => {
    const m = (maps || []).find((x) => x.id === id)
    onChange({ layout: m?.kind ?? layout, mapId: id || null, prices: {}, perks: {} })
  }
  const setPrice = (gid, v) => onChange({ ...value, prices: { ...prices, [gid]: v } })
  const setPerks = (gid, v) => onChange({ ...value, perks: { ...perks, [gid]: v } })

  const afterSave = async (saved) => {
    forgetMap(saved.id) // hình vẽ có thể vừa đổi (sửa sơ đồ chưa dùng)
    setBuilder(null)
    await reload()
    onChange({ layout: saved.kind, mapId: saved.id, prices: saved.id === mapId ? prices : {}, perks: saved.id === mapId ? perks : {} })
  }
  const [dupBusy, setDupBusy] = useState(false)
  /** Bản sao sơ đồ của mình → chọn luôn cho sự kiện, sơ đồ vector thì mở trình dựng để sửa */
  const duplicate = async (src = map) => {
    setDupError('')
    setDupBusy(true)
    try {
      const { map: copy } = await api(`/organizer/venue-maps/${src.id}/duplicate`, { method: 'POST', body: {} })
      await reload()
      onChange({ layout: copy.kind, mapId: copy.id, prices: {}, perks: {} })
      if (isVector(copy)) setBuilder({ initial: copy.spec, mapId: copy.id })
    } catch (err) {
      setDupError(err.message)
    } finally {
      setDupBusy(false)
    }
  }

  const actions = !locked && layout !== 'list' && (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="accent" onClick={() => setBuilder({ initial: null, mapId: null })}>
        <Plus className="size-4" /> Tự dựng sơ đồ mới
      </Button>
      {map?.mine && !map.locked && isVector(map) && (
        <Button size="sm" variant="light" onClick={() => setBuilder({ initial: map.spec, mapId: map.id })}>
          <Pencil className="size-4" /> Sửa sơ đồ
        </Button>
      )}
      {map?.mine && (map.locked || !isVector(map)) && (
        <Button size="sm" variant="light" onClick={() => duplicate()} disabled={dupBusy}>
          <Copy className="size-4" /> Nhân bản để sửa
        </Button>
      )}
    </div>
  )

  return (
    <>
      <Panel title="Kiểu bán vé" action={!locked && <Toggle items={LAYOUTS} value={mode} onChange={setLayout} />}>
        {locked && <p className="-mt-2 mb-3 text-sm text-muted">Sự kiện đã duyệt: không đổi được kiểu bán vé{layout !== 'list' ? ' và sơ đồ' : ''}.</p>}
        {layout === 'list' ? (
          <p className="text-sm text-muted">Khách chọn loại vé trong danh sách, không có sơ đồ. Khai báo các loại vé (GA, VIP…) ở khung bên dưới.</p>
        ) : error ? (
          <p className="text-sm font-semibold text-danger">{error}</p>
        ) : !maps ? (
          <p className="text-sm text-muted">Đang tải danh sách sơ đồ…</p>
        ) : (
          <div className="space-y-4">
            {actions}
            {dupError && <p className="text-sm font-semibold text-danger">{dupError}</p>}
            {!options.length ? (
              <p className="rounded-sm border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
                Bạn chưa có sơ đồ nào. Bấm "Tự dựng sơ đồ mới" để vẽ sân khấu, khu đứng và khối ghế đúng như địa điểm của bạn (có thể tải ảnh sơ đồ thật làm nền để vẽ theo).
              </p>
            ) : (
              <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                <div className="space-y-4">
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-bold">Sơ đồ của tôi</span>
                    <select aria-label="Sơ đồ của tôi" className={inputCls} value={mapId || ''} onChange={(e) => setMap(e.target.value)} disabled={locked}>
                      {!map && <option value="">Chọn sơ đồ</option>}
                      {options.map((m) => (
                        <option key={m.id} value={m.id}>
                          {optionLabel(m)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {map?.locked && !locked && (
                    <p className="text-xs text-muted">Sơ đồ này đang được sự kiện dùng nên không sửa được — dùng "Nhân bản để sửa" để tạo bản mới.</p>
                  )}
                  {map && (
                    <>
                      <ul aria-label="Giá theo nhóm" className="space-y-2.5">
                        {map.groups.map((g) => {
                          const sold = soldGroups.has(g.id)
                          return (
                            <li key={g.id} className="grid grid-cols-[auto_1fr_150px] items-center gap-3">
                              <span className="size-4 rounded-full border border-line" style={{ background: g.color }} />
                              <span className="min-w-0 text-sm">
                                <b>{g.label}</b>
                                <span className="block text-xs text-muted">
                                  {g.capacity.toLocaleString('vi-VN')} chỗ · tối đa {g.maxPerOrder}/đơn{sold ? ' · đã có người mua' : ''}
                                </span>
                              </span>
                              <input
                                aria-label={`Giá nhóm ${g.label}`}
                                className={cn(inputCls, 'text-right tabular-nums')}
                                inputMode="numeric"
                                placeholder="Giá (₫)"
                                value={prices[g.id] ?? ''}
                                disabled={sold}
                                onChange={(e) => setPrice(g.id, e.target.value)}
                              />
                              <textarea
                                aria-label={`Quyền lợi nhóm ${g.label}`}
                                className={cn(inputCls, 'col-span-2 col-start-2 h-auto py-1.5 text-xs')}
                                rows={2}
                                maxLength={500}
                                placeholder="Quyền lợi của vé này, vd 01 vé vào cổng · quà tặng photocard · lối vào riêng"
                                value={perks[g.id] ?? g.perks ?? ''}
                                onChange={(e) => setPerks(g.id, e.target.value)}
                              />
                            </li>
                          )
                        })}
                      </ul>
                      <p className="border-t border-dashed border-line pt-2 text-sm">
                        Tổng sức chứa: <b>{map.capacity.toLocaleString('vi-VN')}</b> chỗ · giá thấp nhất{' '}
                        <b>
                          {(() => {
                            const ps = map.groups.map((g) => toInt(prices[g.id])).filter(Boolean)
                            return ps.length ? formatVND(Math.min(...ps)) : '—'
                          })()}
                        </b>
                      </p>
                    </>
                  )}
                </div>
                {mapId && <MapPreview mapId={mapId} prices={prices} />}
              </div>
            )}
          </div>
        )}
      </Panel>
      {layout === 'list' && children}
      {builder && <MapBuilder initial={builder.initial} mapId={builder.mapId} onClose={() => setBuilder(null)} onSaved={afterSave} />}
    </>
  )
}
