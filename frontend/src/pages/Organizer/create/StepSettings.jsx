import { cn } from '@/utils/utils'
import QuestionsEditor from './QuestionsEditor'
import { Card, Field, inputCls } from './ui'

/** Bước 3 — giờ mở / đóng bán vé, điều khoản */
export default function StepSettings({ d, set, errors, canEditSaleStart, editing, eventId = null }) {
  const field = (k) => (e) => set({ [k]: e.target.value })
  return (
    <div className="space-y-6">
      <Card title="Thời gian bán vé">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Mở bán lúc"
            error={errors.saleStart}
            hint={editing && !canEditSaleStart ? 'Đã mở bán — không đổi được giờ mở bán.' : 'Để trống: mở bán ngay khi sàn duyệt. Phải trước giờ diễn.'}
          >
            <input className={inputCls} type="datetime-local" value={d.saleStart} onChange={field('saleStart')} disabled={editing && !canEditSaleStart} />
          </Field>
          <Field label="Đóng bán lúc" error={errors.saleEnd} hint="Để trống: bán tới khi suất diễn bắt đầu. Sau giờ này khách không đặt được vé.">
            <input className={inputCls} type="datetime-local" value={d.saleEnd} onChange={field('saleEnd')} />
          </Field>
        </div>
      </Card>

      <Card title="Điều khoản sự kiện">
        <Field label="Điều khoản cho người mua vé" error={errors.terms} hint={`Hiện ở trang sự kiện. Cách một dòng trống để tách ý. ${d.terms.length} / 4000 ký tự.`}>
          <textarea
            className={cn(inputCls, 'h-48 py-2.5')}
            value={d.terms}
            onChange={field('terms')}
            maxLength={4000}
            placeholder={'Vé đã mua không hoàn trả, trừ khi sự kiện bị huỷ.\n\nTrẻ em dưới 8 tuổi không được tham gia.'}
          />
        </Field>
      </Card>
      <Card title="Tạo bảng câu hỏi cho người tham gia">
        <p className="mb-4 text-sm text-muted">
          Người mua trả lời ở bước giữa “chọn vé” và “thanh toán” (có đồng hồ đếm ngược). Câu đã có người trả lời thì không xoá hay đổi loại được.
        </p>
        <QuestionsEditor eventId={eventId} value={d.questions ?? null} onChange={(questions) => set({ questions })} />
        {errors.questions && <p role="alert" className="mt-3 text-xs font-semibold text-danger">{errors.questions}</p>}
      </Card>
    </div>
  )
}
