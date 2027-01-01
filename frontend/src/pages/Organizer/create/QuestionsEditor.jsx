import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useEventQuestions } from '@/hooks/useEventQuestions'
import Button from '@/components/common/Button'
import { cn } from '@/utils/utils'
import { DEFAULT_TERMS, KIND_LABEL, MAX_QUESTIONS, TEMPLATES, newQuestion } from './questions'
import { inputCls } from './ui'

const TERMS_ID = DEFAULT_TERMS.id
const hasOptions = (kind) => kind === 'choice' || kind === 'multi'

/**
 * Bảng câu hỏi cho người tham gia (spec 2026-11-11, mục 7; bố cục theo bước Cài đặt của Ticketbox): giới thiệu 3 mẫu câu hỏi,
 * công tắc "Mở bảng câu hỏi", và khi bật thì danh sách + nút thêm theo từng mẫu.
 * value = null cho tới khi BTC sửa gì đó: lúc đó hiển thị câu đã lưu của sự kiện (sửa) hoặc chỉ câu Điều khoản (tạo mới) và KHÔNG
 * gửi gì lên máy chủ. Công tắc tự bật nếu sự kiện đã có câu hỏi riêng; tắt = chỉ còn câu Điều khoản (câu riêng bị bỏ).
 * Chỉ hiển thị + sửa danh sách; lưu do EventWizard làm sau khi sự kiện đã được lưu.
 */
export default function QuestionsEditor({ eventId = null, value, onChange }) {
  const saved = useEventQuestions(eventId)
  const [open, setOpen] = useState(null) // null = tự suy ra từ danh sách; true / false = BTC đã bấm công tắc
  if (value === null && saved.loading) return <p className="text-sm text-muted">Đang tải bảng câu hỏi…</p>
  // Tải câu hỏi đã lưu LỖI (sự kiện đang sửa): khoá bộ soạn. Nếu cho sửa trên danh sách mặc định thì lần "Lưu" sẽ thay cả danh sách
  // và xoá mọi câu hỏi chưa có người trả lời của BTC.
  if (value === null && saved.error) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-danger bg-danger/10 px-3 py-2 text-sm font-medium text-danger">
        <span>Không tải được bảng câu hỏi: {saved.error}</span>
        <Button variant="light" size="sm" onClick={saved.reload}>Thử lại</Button>
      </div>
    )
  }
  const items = value ?? saved.questions?.map((q) => ({ ...q, help: q.help ?? '' })) ?? [DEFAULT_TERMS]
  const enabled = open ?? items.some((q) => q.id !== TERMS_ID)

  const toggle = () => {
    if (enabled && items.some((q) => q.id !== TERMS_ID)) onChange(items.filter((q) => q.id === TERMS_ID))
    setOpen(!enabled)
  }
  const change = (i, patch) => onChange(items.map((q, j) => (j === i ? { ...q, ...patch } : q)))
  const move = (i, by) => {
    const next = [...items]
    ;[next[i], next[i + by]] = [next[i + by], next[i]]
    onChange(next)
  }
  const remove = (i) => onChange(items.filter((_, j) => j !== i))

  return (
    <section className="space-y-4">
      <div className="space-y-1 text-sm">
        <p>Tạo câu hỏi cho người tham gia với 3 mẫu:</p>
        <ol className="list-decimal pl-5 text-muted">
          {TEMPLATES.map((t) => (
            <li key={t.kind}>{t.label}</li>
          ))}
        </ol>
        <p className="text-xs text-muted">Người mua luôn phải đồng ý Điều khoản và điều kiện của chương trình ở bước Thanh toán (câu này có sẵn, không xoá được).</p>
      </div>

      <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Mở bảng câu hỏi"
          onClick={toggle}
          className={cn('relative h-6 w-11 shrink-0 rounded-full border border-line transition-colors', enabled ? 'bg-ok' : 'bg-ink/20')}
        >
          <span className={cn('absolute top-0.5 size-4 rounded-full bg-surface shadow transition-all', enabled ? 'left-[1.375rem]' : 'left-0.5')} />
        </button>
        <span onClick={toggle}>Mở chức năng này (tạo câu hỏi cho người tham gia)</span>
      </label>

      {enabled && (
        <div className="space-y-4">
          <ol className="space-y-4">
            {items.map((q, i) => {
              const n = i + 1
              const terms = q.id === TERMS_ID
              return (
                <li key={q.id ?? q._key} className="space-y-3 rounded-sm border border-line bg-white p-4">
                  <p className="text-sm font-semibold">Câu {n}{terms && <span className="font-normal text-muted"> · có sẵn, không xoá được</span>}</p>
                  <div className="grid gap-3 sm:grid-cols-[1fr_13rem]">
                    <input className={inputCls} aria-label={`Câu hỏi ${n}`} value={q.label} maxLength={200} placeholder="Nội dung câu hỏi" onChange={(e) => change(i, { label: e.target.value })} />
                    <select className={inputCls} aria-label={`Loại câu hỏi ${n}`} value={q.kind} disabled={terms || Boolean(q.id)} onChange={(e) => change(i, { kind: e.target.value })}>
                      {Object.entries(KIND_LABEL)
                        .filter(([k]) => k !== 'consent' || q.kind === 'consent')
                        .map(([k, label]) => (
                          <option key={k} value={k}>{label}</option>
                        ))}
                    </select>
                  </div>
                  <input className={inputCls} aria-label={`Mô tả câu hỏi ${n}`} value={q.help ?? ''} maxLength={300} placeholder="Mô tả ngắn (không bắt buộc)" onChange={(e) => change(i, { help: e.target.value })} />
                  {hasOptions(q.kind) && (
                    <textarea
                      className={`${inputCls} h-24 py-2`}
                      aria-label={`Lựa chọn câu hỏi ${n}`}
                      placeholder={'Mỗi lựa chọn một dòng (2–8 lựa chọn)'}
                      value={q.optionsText ?? (q.options || []).join('\n')}
                      onChange={(e) => change(i, { optionsText: e.target.value })}
                    />
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex min-h-11 items-center gap-2 text-sm font-semibold md:min-h-0">
                      <input type="checkbox" className="size-4 accent-ok" aria-label={`Bắt buộc câu hỏi ${n}`} checked={terms ? true : q.required} disabled={terms} onChange={(e) => change(i, { required: e.target.checked })} />
                      Bắt buộc trả lời
                    </label>
                    <div className="flex gap-1.5">
                      <Button variant="light" size="sm" aria-label={`Lên câu hỏi ${n}`} disabled={i === 0} onClick={() => move(i, -1)}>
                        <ArrowUp className="size-4" />
                      </Button>
                      <Button variant="light" size="sm" aria-label={`Xuống câu hỏi ${n}`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                        <ArrowDown className="size-4" />
                      </Button>
                      {!terms && (
                        <Button variant="dangerLight" size="sm" aria-label={`Xoá câu hỏi ${n}`} onClick={() => remove(i)}>
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
          <div className="flex flex-wrap gap-2">
            {TEMPLATES.map((t) => (
              <Button key={t.kind} variant="light" aria-label={`Thêm câu hỏi ${t.label.toLowerCase()}`} onClick={() => onChange([...items, newQuestion(t.kind)])} disabled={items.length >= MAX_QUESTIONS}>
                <Plus className="size-4" /> {t.label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
