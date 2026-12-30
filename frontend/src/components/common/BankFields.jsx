import { useTranslation } from 'react-i18next'
import { BANKS } from '@/constants/banks'
import { Field, inputCls } from '@/pages/Organizer/create/ui'
import { normalizeVi } from '@/utils/utils'

export const cleanHolder = (s) => normalizeVi(s).toUpperCase().trim().replace(/\s+/g, ' ')
export const digits = (s) => s.replace(/[ .-]/g, '')
/** "9876 5432 10": tách bốn số một cho dễ so với ứng dụng ngân hàng */
export const spaced = (s) => s.replace(/(\d{4})(?=\d)/g, '$1 ')

/** f = { bankName, number, again, holder } → { ô: câu lỗi } (khóa dịch tiếng Việt) */
export function bankErrors(f) {
  const errs = {}
  if (!f.bankName) errs.bankName = 'Vui lòng chọn ngân hàng'
  if (!/^\d{6,20}$/.test(digits(f.number))) errs.number = 'Số tài khoản chỉ gồm 6–20 chữ số'
  else if (digits(f.again) !== digits(f.number)) errs.again = 'Hai lần nhập số tài khoản chưa giống nhau'
  if (cleanHolder(f.holder).length < 2) errs.holder = 'Vui lòng nhập tên chủ tài khoản'
  return errs
}

/** Bốn ô tài khoản ngân hàng: chọn ngân hàng, số tài khoản hai lần, chủ tài khoản */
export default function BankFields({ value: f, errors, onChange }) {
  const { t } = useTranslation()
  const set = (k) => (e) => onChange({ [k]: e.target.value })
  const err = (k) => errors[k] && t(errors[k])
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field className="sm:col-span-2" label={t('Ngân hàng')} error={err('bankName')}>
        <select className={inputCls} value={f.bankName} onChange={set('bankName')}>
          <option value="">{t('Chọn ngân hàng')}</option>
          {BANKS.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
      </Field>
      <Field label={t('Số tài khoản')} error={err('number')}>
        <input className={`${inputCls} tabular-nums`} inputMode="numeric" autoComplete="off" maxLength={26} value={f.number} onChange={set('number')} />
      </Field>
      <Field label={t('Nhập lại số tài khoản')} error={err('again')}>
        <input className={`${inputCls} tabular-nums`} inputMode="numeric" autoComplete="off" maxLength={26} value={f.again} onChange={set('again')} />
      </Field>
      <Field className="sm:col-span-2" label={t('Chủ tài khoản')} error={err('holder')} hint={t('Chữ hoa không dấu, đúng như trên ứng dụng ngân hàng.')}>
        <input className={inputCls} autoComplete="off" maxLength={60} value={f.holder} onChange={set('holder')} onBlur={() => onChange({ holder: cleanHolder(f.holder) })} placeholder="NGUYEN VAN A" />
      </Field>
    </div>
  )
}
