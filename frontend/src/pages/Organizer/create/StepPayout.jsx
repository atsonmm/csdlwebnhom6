import { Landmark } from 'lucide-react'
import { FEE_RATE } from '@/utils/dashboard'
import Button from '@/components/common/Button'
import { Card, ErrorBox } from './ui'

/** Bước 4: xem tài khoản nhận tiền đã lưu. Thêm / đổi chỉ ở trang Rút tiền (cần mật khẩu); nội dung đang điền vẫn được giữ nháp */
export default function StepPayout({ payout, error }) {
  return (
    <Card title="Thông tin thanh toán" aside={<Landmark className="size-7 text-ok" />}>
      {payout ? (
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
          {[['Ngân hàng', payout.bankName], ['Số tài khoản', `**** ${payout.last4}`], ['Chủ tài khoản', payout.accountHolder]].map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="mt-0.5 break-words font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm">Bạn chưa lưu tài khoản nhận tiền. Thêm tài khoản rồi quay lại đây, phần đã điền vẫn còn nguyên.</p>
      )}
      <p className="mt-5 text-sm text-muted">
        TicketNow chuyển tiền bán vé (đã trừ phí sàn {FEE_RATE}%) vào tài khoản này khi bạn gửi yêu cầu rút tiền, sau khi sự kiện diễn xong.
      </p>
      <Button as="a" href="/ban-to-chuc?muc=withdrawals" variant={payout ? 'light' : 'accent'} className="mt-4">
        {payout ? 'Đổi ở trang Rút tiền' : 'Thêm tài khoản nhận tiền'}
      </Button>
      {error && (
        <div className="mt-4">
          <ErrorBox message={error} />
        </div>
      )}
    </Card>
  )
}
