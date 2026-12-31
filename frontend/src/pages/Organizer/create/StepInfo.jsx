import { useState } from 'react'
import { Globe, MapPin } from 'lucide-react'
import { categories } from '@/constants/navigation'
import { useProvinces, useWards } from '@/hooks/useLocations'
import { cn } from '@/utils/utils'
import ImageDrop from './ImageDrop'
import ContentEditor from './ContentEditor'
import { Card, EditSaved, Field, inputCls } from './ui'

const MODES = [
  { online: false, label: 'Sự kiện Offline', icon: MapPin, note: 'Tổ chức tại một địa điểm' },
  { online: true, label: 'Sự kiện Online', icon: Globe, note: 'Zoom, YouTube, Google Meet…' },
]

/** Tỉnh / thành → phường / xã (tải theo tỉnh) → số nhà, tên đường. Sự kiện cũ chưa có mã tỉnh: vẫn hiện địa chỉ chữ */
function AddressFields({ d, set, errors, locked }) {
  const { provinces, error: provincesError } = useProvinces()
  const { wards, loading: wardsLoading, error: wardsError } = useWards(d.provinceCode)
  const legacy = d.provinceCode == null && d.city.trim() !== ''

  const pickProvince = (e) => {
    const code = e.target.value ? Number(e.target.value) : null
    const p = (provinces || []).find((x) => x.code === code)
    set({ provinceCode: code, wardCode: null, city: p ? p.shortName : '' }) // đổi tỉnh → bỏ phường cũ
  }

  return (
    <>
      <Field label="Tên địa điểm" required error={errors.venue} className="sm:col-span-2">
        <input className={inputCls} value={d.venue} onChange={(e) => set({ venue: e.target.value })} maxLength={80} placeholder="VD: Nhà hát Lớn Hà Nội" disabled={locked} />
      </Field>
      <Field label="Tỉnh / Thành phố" required error={errors.city || provincesError} hint="Theo đơn vị hành chính mới (từ 01/07/2025).">
        <select className={inputCls} value={d.provinceCode ?? ''} onChange={pickProvince} disabled={locked || !provinces}>
          <option value="">{provinces ? (legacy ? `${d.city} (địa chỉ cũ) — chọn lại tỉnh / thành` : 'Chọn tỉnh / thành phố') : 'Đang tải…'}</option>
          {(provinces || []).map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Phường / Xã" error={wardsError} hint={d.provinceCode == null ? 'Chọn tỉnh / thành trước.' : undefined}>
        <select
          className={inputCls}
          value={d.wardCode ?? ''}
          onChange={(e) => set({ wardCode: e.target.value ? Number(e.target.value) : null })}
          disabled={d.provinceCode == null || wardsLoading}
        >
          <option value="">{wardsLoading ? 'Đang tải…' : 'Chọn phường / xã'}</option>
          {(wards || []).map((w) => (
            <option key={w.code} value={w.code}>
              {w.name}
            </option>
          ))}
        </select>
      </Field>
      {legacy ? (
        <Field label="Địa chỉ" className="sm:col-span-2">
          <input className={inputCls} value={d.address} onChange={(e) => set({ address: e.target.value })} maxLength={200} title="Địa chỉ nhập trước khi có danh sách tỉnh / phường" />
        </Field>
      ) : (
        <Field label="Số nhà, tên đường" required error={errors.street} className="sm:col-span-2">
          <input className={inputCls} value={d.street} onChange={(e) => set({ street: e.target.value })} maxLength={80} placeholder="VD: 1 Tràng Tiền" />
        </Field>
      )}
    </>
  )
}

/** Khối Ban tổ chức: đã có hồ sơ → chỉ hiện lại, bấm Sửa mới mở ô nhập; chưa có (BTC cũ) → điền tại đây. Lưu lên hồ sơ, dùng cho mọi sự kiện */
function OrganizerBlock({ d, set, errors }) {
  const org = d.organizer
  const setOrg = (patch) => set({ organizer: { ...org, ...patch } })
  const [editing, setEditing] = useState(org.orgName.trim().length < 2)
  if (!editing && !errors.orgName && !errors.orgDescription)
    return (
      <Card title="Ban tổ chức" aside={<EditSaved label="Sửa thông tin ban tổ chức" onClick={() => setEditing(true)} />}>
        <div className="flex items-start gap-4">
          {org.logoUrl && <img src={org.logoUrl} alt="Logo ban tổ chức" className="size-16 shrink-0 rounded-sm border border-line object-contain" />}
          <div className="min-w-0">
            <p className="font-semibold">{org.orgName}</p>
            {org.description && <p className="mt-1 text-sm whitespace-pre-line text-muted">{org.description}</p>}
            <p className="mt-2 text-xs text-muted">Lấy từ hồ sơ Ban tổ chức của bạn, không cần điền lại.</p>
          </div>
        </div>
      </Card>
    )
  return (
    <Card title="Ban tổ chức">
      <div className="grid gap-5 sm:grid-cols-[180px_1fr]">
        <ImageDrop kind="logo" label="Logo ban tổ chức" size="275×275" aspect="1 / 1" value={org.logoUrl} onChange={(url) => setOrg({ logoUrl: url })} />
        <div className="space-y-4">
          <Field label="Tên ban tổ chức" required error={errors.orgName}>
            <input className={inputCls} value={org.orgName} onChange={(e) => setOrg({ orgName: e.target.value })} maxLength={80} placeholder="VD: Công ty Sự kiện ABC" />
          </Field>
          <Field label="Thông tin ban tổ chức" error={errors.orgDescription} hint={`${org.description.length} / 500 ký tự · hiện ở mục "Ban tổ chức" của mọi sự kiện.`}>
            <textarea className={cn(inputCls, 'h-28 py-2.5')} value={org.description} onChange={(e) => setOrg({ description: e.target.value })} maxLength={500} placeholder="Giới thiệu ngắn về đơn vị tổ chức…" />
          </Field>
        </div>
      </div>
    </Card>
  )
}

/** Bước 1 — ảnh, tên, Offline / Online + địa chỉ, thể loại, mô tả (mẫu), khối Ban tổ chức, email liên hệ */
export default function StepInfo({ d, set, errors, locked }) {
  return (
    <div className="space-y-6">
      <Card title="Ảnh sự kiện">
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]">
          <ImageDrop kind="poster" label="Ảnh poster" size="720×958" aspect="720 / 958" value={d.posterUrl} onChange={(url) => set({ posterUrl: url })} />
          <ImageDrop kind="banner" label="Ảnh nền (banner)" size="1280×720" aspect="1280 / 720" value={d.bannerUrl} onChange={(url) => set({ bannerUrl: url })} />
        </div>
        <p className="mt-3 text-xs text-muted">Poster hiện trên thẻ sự kiện ở trang chủ, banner hiện ở đầu trang sự kiện. Không bắt buộc, có thể thêm sau.</p>
      </Card>

      <Card title="Tên sự kiện">
        <Field label="Tên sự kiện" required error={errors.title}>
          <input className={inputCls} value={d.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} placeholder="VD: Đêm Nhạc Mùa Đông 2026" disabled={locked} />
        </Field>
      </Card>

      <Card title="Địa chỉ sự kiện">
        <div className="grid gap-4 sm:grid-cols-2">
          <div role="radiogroup" aria-label="Hình thức tổ chức" className="grid grid-cols-2 gap-2 sm:col-span-2 sm:max-w-md">
            {MODES.map(({ online, label, icon: Icon, note }) => (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={d.isOnline === online}
                disabled={locked}
                onClick={() => set({ isOnline: online })}
                className={cn(
                  'flex items-start gap-2 rounded-sm border p-2.5 text-left text-xs transition disabled:opacity-60',
                  d.isOnline === online ? 'border-accent bg-accent/10' : 'border-line bg-white hover:border-ink',
                )}
              >
                <Icon className="mt-0.5 size-4 shrink-0" />
                <span>
                  <b className="block text-sm">{label}</b>
                  {note}
                </span>
              </button>
            ))}
          </div>
          {d.isOnline ? (
            <>
              <Field label="Nền tảng tổ chức" required error={errors.venue}>
                <input className={inputCls} value={d.venue} onChange={(e) => set({ venue: e.target.value })} maxLength={120} placeholder="Zoom / YouTube Live" disabled={locked} />
              </Field>
              <Field label="Link / hướng dẫn tham gia" hint="Không bắt buộc, tối đa 200 ký tự.">
                <input className={inputCls} value={d.address} onChange={(e) => set({ address: e.target.value })} maxLength={200} placeholder="Link sẽ gửi sau khi mua vé" />
              </Field>
            </>
          ) : (
            <AddressFields d={d} set={set} errors={errors} locked={locked} />
          )}
        </div>
      </Card>

      <Card title="Thể loại & thông tin sự kiện">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Thể loại sự kiện" required>
            <select className={inputCls} value={d.category} onChange={(e) => set({ category: e.target.value })} disabled={locked}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          <ContentEditor d={d} set={set} error={errors.description} />
        </div>
      </Card>

      <OrganizerBlock d={d} set={set} errors={errors} />

      <Card title="Liên hệ">
        <Field
          label="Email liên hệ (không bắt buộc)"
          error={errors.contactEmail}
          hint="Có email: trang sự kiện hiện nút Liên hệ, câu hỏi của khách gửi về đây và khách không thấy địa chỉ này. Để trống: không có nút."
        >
          <input className={inputCls} type="text" inputMode="email" autoComplete="email" value={d.contactEmail} onChange={(e) => set({ contactEmail: e.target.value })} maxLength={254} placeholder="VD: hotro@congty.vn" />
        </Field>
      </Card>
    </div>
  )
}
