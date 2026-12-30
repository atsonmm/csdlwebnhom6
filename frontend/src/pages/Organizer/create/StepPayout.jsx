import { useState } from 'react'
import { Landmark } from 'lucide-react'
import { FEE_RATE } from '@/utils/dashboard'
import { Card, EditSaved, Field, inputCls } from './ui'

/** Bước 4 — tài khoản nhận tiền (lưu lên hồ sơ Ban tổ chức, điền sẵn khi rút tiền) */
export default function StepPayout({ d, set, errors }) {
  const p = d.payout
  const field = (k) => (e) => set({ payout: { ...p, [k]: e.target.value } })
  const [editing, setEditing] = useState(![p.bankName, p.accountNumber, p.accountHolder].every((v) => v.trim()))
  if (!editing && !Object.keys(errors).length)
    return (
      <Card title="Thông tin thanh toán" aside={<EditSaved label="Đổi tài khoản nhận tiền" onClick={() => setEditing(true)} />}>
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {[['Ngân hàng', p.bankName], ['Chi nhánh', p.branch], ['Số tài khoản', p.accountNumber], ['Chủ tài khoản', p.accountHolder]].filter((r) => r[1]).map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="mt-0.5 font-semibold break-words">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 text-sm text-muted">
          TicketNow chuyển tiền bán vé (đã trừ phí sàn {FEE_RATE}%) vào tài khoản này khi bạn gửi yêu cầu rút tiền, sau khi sự kiện diễn xong. Lấy từ hồ sơ của bạn, không cần điền lại.
        </p>
      </Card>
    )
  return (
    <Card title="Thông tin thanh toán" aside={<Landmark className="size-7 text-ok" />}>
      <p className="-mt-2 mb-5 text-sm text-muted">
        TicketNow chuyển tiền bán vé (đã trừ phí sàn {FEE_RATE}%) vào tài khoản này khi bạn gửi yêu cầu rút tiền, sau khi sự kiện diễn xong.
        Thông tin được lưu cho mọi sự kiện của bạn.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Chủ tài khoản" required error={errors.accountHolder}>
          <input className={inputCls} value={p.accountHolder} onChange={field('accountHolder')} maxLength={60} placeholder="CONG TY SU KIEN ABC" />
        </Field>
        <Field label="Số tài khoản" required error={errors.accountNumber}>
          <input className={inputCls} inputMode="numeric" value={p.accountNumber} onChange={field('accountNumber')} maxLength={20} placeholder="0123456789" />
        </Field>
        <Field label="Tên ngân hàng" required error={errors.bankName}>
          <input className={inputCls} value={p.bankName} onChange={field('bankName')} maxLength={60} placeholder="Vietcombank" />
        </Field>
        <Field label="Chi nhánh" error={errors.branch} hint="Không bắt buộc.">
          <input className={inputCls} value={p.branch} onChange={field('branch')} maxLength={60} placeholder="Hà Nội" />
        </Field>
      </div>
    </Card>
  )
}
