import { Landmark } from 'lucide-react'
import { Panel } from '@/components/common/widgets'
import Button from '@/components/common/Button'

/** "**** 6789": chỉ hiện 4 số cuối của tài khoản nhận tiền */
export const masked = (accountNo) => `**** ${String(accountNo ?? '').slice(-4)}`

/** Khối "Tài khoản nhận tiền" trên trang Rút tiền: nơi duy nhất để lưu / đổi */
export default function PayoutAccount({ account, pending, onEdit }) {
  const blocked = pending ? 'Đang có yêu cầu rút chờ xử lý nên chưa đổi được tài khoản.' : ''
  return (
    <Panel
      title="Tài khoản nhận tiền"
      action={
        <Button variant={account ? 'light' : 'accent'} disabled={Boolean(blocked)} onClick={onEdit}>
          {account ? 'Thay đổi' : 'Thêm tài khoản'}
        </Button>
      }
    >
      <div className="flex items-start gap-3">
        <Landmark className="mt-0.5 size-6 shrink-0 text-ok" />
        {account ? (
          <div className="min-w-0">
            <p className="font-semibold tabular-nums">
              {account.bankName} · {masked(account.last4)}
            </p>
            <p className="break-words text-sm text-muted">{account.accountHolder}</p>
          </div>
        ) : (
          <p className="text-sm">Bạn chưa lưu tài khoản nào. Thêm một lần, mọi khoản rút sau này đều chuyển về đây.</p>
        )}
      </div>
      {blocked && <p className="mt-3 text-sm text-muted">{blocked}</p>}
    </Panel>
  )
}
