import { BANKS } from '@/constants/banks'
import { Building2, User } from 'lucide-react'
import { categories } from '@/constants/navigation'
import { useProvinces } from '@/hooks/useLocations'
import { cn } from '@/utils/utils'
import { FEE_RATE } from '@/utils/dashboard'
import ImageDrop from '../create/ImageDrop'
import { Field, inputCls } from '../create/ui'
import { DESCRIPTION_MAX, DESCRIPTION_MIN } from './form'

const KINDS = [
  { id: 'company', label: 'Doanh nghiệp / tổ chức', note: 'Công ty, nhà hát, câu lạc bộ có mã số thuế', icon: Building2 },
  { id: 'individual', label: 'Cá nhân', note: 'Nghệ sĩ, nhóm hoặc người tự tổ chức', icon: User },
]

export function StepOrg({ d, set, errors }) {
  const text = (k) => ({ value: d[k], onChange: (e) => set({ [k]: e.target.value }), 'aria-invalid': !!errors[k] })
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div role="radiogroup" aria-label="Loại hình" className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
        {KINDS.map(({ id, label, note, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={d.kind === id}
            onClick={() => set({ kind: id })}
            className={cn('flex items-start gap-3 rounded-sm border p-4 text-left transition', d.kind === id ? 'border-accent bg-accent/10' : 'border-line bg-white hover:border-ink')}
          >
            <Icon className={cn('mt-0.5 size-5 shrink-0', d.kind === id ? 'text-accent' : 'text-muted')} />
            <span>
              <b className="block text-sm">{label}</b>
              <span className="mt-0.5 block text-xs text-muted">{note}</span>
            </span>
          </button>
        ))}
      </div>
      <Field label={d.kind === 'company' ? 'Tên doanh nghiệp / tổ chức' : 'Tên hiển thị khi bán vé'} required error={errors.orgName} hint="Khách mua vé sẽ thấy tên này." className={d.kind === 'company' ? '' : 'sm:col-span-2'}>
        <input className={inputCls} {...text('orgName')} maxLength={80} autoComplete="organization" placeholder={d.kind === 'company' ? 'Công ty Sự kiện ABC' : 'An Nguyễn Live'} />
      </Field>
      {d.kind === 'company' && (
        <Field label="Mã số thuế" required error={errors.taxCode} hint="Dùng để đối chiếu khi duyệt, không hiện công khai.">
          <input className={inputCls} {...text('taxCode')} maxLength={14} inputMode="numeric" placeholder="0101234567" />
        </Field>
      )}
      <Field label="Lĩnh vực tổ chức chính" required error={errors.category}>
        <select className={inputCls} {...text('category')}>
          <option value="">Chọn lĩnh vực</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Website hoặc trang mạng xã hội" error={errors.website} hint="Không bắt buộc, nhưng giúp sàn xác minh dễ hơn.">
        <input className={inputCls} type="url" {...text('website')} maxLength={200} placeholder="https://facebook.com/…" />
      </Field>
      <Field label="Giới thiệu đơn vị" required error={errors.description} hint={`${d.description.trim().length} / ${DESCRIPTION_MAX} ký tự, tối thiểu ${DESCRIPTION_MIN}`} className="sm:col-span-2">
        <textarea className={cn(inputCls, 'h-28 py-2.5')} {...text('description')} maxLength={DESCRIPTION_MAX} placeholder="Bạn đã tổ chức những sự kiện nào, quy mô ra sao, sắp tới dự định làm gì?" />
      </Field>
      <div className="flex flex-col gap-4 sm:col-span-2 sm:flex-row sm:items-center">
        <ImageDrop kind="logo" label="Logo đơn vị" size="275×275" aspect="1 / 1" fit="contain" value={d.logoUrl} onChange={(url) => set({ logoUrl: url })} className="w-44 shrink-0" />
        <p className="text-sm text-muted">Logo hiện trên trang sự kiện và trang giới thiệu của bạn. Chưa có thì bỏ qua, thêm sau vẫn được.</p>
      </div>
    </div>
  )
}

export function StepContact({ d, set, errors }) {
  const { provinces, error } = useProvinces()
  const text = (k) => ({ value: d[k], onChange: (e) => set({ [k]: e.target.value }), 'aria-invalid': !!errors[k] })
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Họ tên người đại diện" required error={errors.contactName}>
        <input className={inputCls} {...text('contactName')} maxLength={60} autoComplete="name" />
      </Field>
      <Field label="Chức vụ" hint="Không bắt buộc.">
        <input className={inputCls} {...text('contactTitle')} maxLength={60} placeholder="Giám đốc, trưởng ban tổ chức…" />
      </Field>
      <Field label="Số điện thoại" required error={errors.phone} hint="Sàn gọi số này khi cần xác minh.">
        <input className={inputCls} type="tel" {...text('phone')} maxLength={20} autoComplete="tel" placeholder="0912345678" />
      </Field>
      <Field label="Email liên hệ" required error={errors.email}>
        <input className={inputCls} type="email" {...text('email')} maxLength={254} autoComplete="email" />
      </Field>
      <Field label="Tỉnh / Thành phố" required error={errors.provinceCode || error}>
        <select className={inputCls} value={d.provinceCode ?? ''} onChange={(e) => set({ provinceCode: e.target.value ? Number(e.target.value) : null })} disabled={!provinces}>
          <option value="">{provinces ? 'Chọn tỉnh / thành phố' : 'Đang tải…'}</option>
          {(provinces || []).map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={d.kind === 'company' ? 'Địa chỉ trụ sở' : 'Địa chỉ liên hệ'} required error={errors.address}>
        <input className={inputCls} {...text('address')} maxLength={200} autoComplete="street-address" placeholder="Số nhà, đường, phường / xã" />
      </Field>
    </div>
  )
}

export function StepBank({ d, set, errors }) {
  const p = d.payout
  const text = (k) => ({ value: p[k], onChange: (e) => set({ payout: { ...p, [k]: e.target.value } }), 'aria-invalid': !!errors[k] })
  return (
    <>
      <p className="mb-5 text-sm text-muted">
        TicketNow chuyển tiền bán vé, sau khi trừ phí sàn {FEE_RATE}%, vào tài khoản này. {d.kind === 'company' ? 'Nên dùng tài khoản đứng tên doanh nghiệp.' : 'Tài khoản cần đứng tên người đại diện.'}
      </p>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Ngân hàng" required error={errors.bankName}>
          <select className={inputCls} {...text('bankName')}>
            <option value="">Chọn ngân hàng</option>
            {BANKS.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </Field>
        <Field label="Chi nhánh" hint="Không bắt buộc.">
          <input className={inputCls} {...text('branch')} maxLength={60} placeholder="Hà Nội" />
        </Field>
        <Field label="Số tài khoản" required error={errors.accountNumber}>
          <input className={inputCls} {...text('accountNumber')} inputMode="numeric" maxLength={24} autoComplete="off" placeholder="0123456789" />
        </Field>
        <Field label="Chủ tài khoản" required error={errors.accountHolder} hint="Viết như trên thẻ hoặc ứng dụng ngân hàng.">
          <input className={inputCls} {...text('accountHolder')} maxLength={60} placeholder={d.kind === 'company' ? 'CONG TY SU KIEN ABC' : 'NGUYEN VAN AN'} />
        </Field>
      </div>
    </>
  )
}
