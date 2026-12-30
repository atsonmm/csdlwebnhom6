import { categories } from '@/constants/navigation'
import { cn } from '@/utils/utils'

function Block({ title, onEdit, rows }) {
  return (
    <section className="py-5 first:pt-0 last:pb-0">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="font-sans text-sm font-bold tracking-normal">{title}</h3>
        {onEdit && (
          <button type="button" onClick={onEdit} className="min-h-11 px-1 text-sm font-semibold text-accent underline underline-offset-4 md:min-h-0">
            Sửa <span className="sr-only">{title}</span>
          </button>
        )}
      </div>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {rows.filter((r) => r[1]).map(([label, value, wide]) => (
          <div key={label} className={cn('min-w-0', wide && 'sm:col-span-2')}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-0.5 text-sm font-semibold break-words whitespace-pre-line">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Toàn bộ hồ sơ ở dạng đọc: bước Xác nhận, trang chờ duyệt và màn hình duyệt của Admin dùng chung */
export default function ApplicationSummary({ a, provinceName, onEdit }) {
  const p = a.payout
  return (
    <div className="divide-y divide-line">
      <Block
        title="Đơn vị tổ chức"
        onEdit={onEdit && (() => onEdit(0))}
        rows={[
          ['Loại hình', a.kind === 'company' ? 'Doanh nghiệp / tổ chức' : 'Cá nhân'],
          ['Tên đơn vị', a.orgName],
          ['Mã số thuế', a.kind === 'company' && a.taxCode],
          ['Lĩnh vực chính', categories.find((c) => c.id === a.category)?.label],
          ['Website / trang mạng xã hội', a.website, true],
          ['Giới thiệu', a.description, true],
        ]}
      />
      <Block
        title="Người liên hệ"
        onEdit={onEdit && (() => onEdit(1))}
        rows={[
          ['Người đại diện', a.contactName],
          ['Chức vụ', a.contactTitle],
          ['Điện thoại', a.phone],
          ['Email', a.email],
          ['Địa chỉ', [a.address, a.provinceName || provinceName].filter(Boolean).join(', '), true],
        ]}
      />
      <Block
        title="Tài khoản nhận tiền"
        onEdit={onEdit && (() => onEdit(2))}
        rows={[
          ['Ngân hàng', p.bankName],
          ['Chi nhánh', p.branch],
          ['Số tài khoản', p.accountNumber],
          ['Chủ tài khoản', p.accountHolder],
        ]}
      />
    </div>
  )
}
