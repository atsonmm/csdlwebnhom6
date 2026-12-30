import { useEffect, useMemo, useRef, useState } from 'react'
import { useEscapeKey } from '@/hooks'
import { useDraftState } from '@/hooks/useDraftState'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { api } from '@/services/api'
import { forgetEventDetail } from '@/hooks/useEventDetail'
import { saveEventQuestions } from '@/hooks/useEventQuestions'
import { useMap } from '@/hooks/useMap'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { buildPayload, draftFromForm, emptyDraft, mergeDraft, validateStep } from './payload'
import { toPayload } from './questions'
import StepInfo from './StepInfo'
import StepPayout from './StepPayout'
import StepSettings from './StepSettings'
import StepTickets from './StepTickets'
import Stepper, { STEPS } from './Stepper'
import { ErrorBox } from './ui'

/** Câu lỗi của máy chủ → bước chứa ô sai (để đưa BTC về đúng chỗ) */
export function stepOfError(message) {
  if (/ngân hàng|tài khoản|Chi nhánh|nhận tiền/i.test(message)) return 3
  if (/mở bán|đóng bán|Điều khoản|câu hỏi/i.test(message)) return 2
  if (/Loại vé|Nhóm|Ngày diễn|Giờ bắt đầu|Giờ kết thúc|sơ đồ|kiểu bán|giá/i.test(message)) return 1
  return 0
}

/** Hỏi lại trước khi bỏ phần đang điền (bấm Huỷ sẽ xoá luôn bản nháp) */
function DiscardDialog({ onStay, onDiscard }) {
  useEscapeKey(onStay, true)
  return (
    <div className="fixed inset-0 z-[80] m-0! flex items-center justify-center bg-ink/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="discard-title" className="w-full max-w-sm rounded-sm border border-line bg-surface p-6">
        <h2 id="discard-title" className="font-display text-xl font-medium">Bỏ phần đang điền?</h2>
        <p className="mt-3 text-sm">Nội dung bạn vừa điền sẽ bị xoá và không lấy lại được.</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button variant="dangerLight" onClick={onDiscard}>Bỏ và thoát</Button>
          <Button variant="accent" autoFocus onClick={onStay}>Ở lại</Button>
        </div>
      </div>
    </div>
  )
}

/**
 * Wizard 4 bước tạo / sửa sự kiện (kiểu Ticketbox): Thông tin → Thời gian & Loại vé → Cài đặt → Thông tin thanh toán.
 * Tạo mới: "Tiếp tục" kiểm tra bước hiện tại; bước cuối "Gửi sàn duyệt".
 * Sửa (eventId): đi tự do giữa các bước, "Lưu thay đổi" ở mọi bước; mode='limited' khoá phần người mua đã dựa vào.
 * draftKey: có → nội dung đang điền + bước đang đứng được lưu trong trình duyệt, tải lại trang không mất
 *           (tạo mới: localStorage; sửa: sessionStorage). Xoá khi gửi xong hoặc bấm Huỷ.
 */
export default function EventWizard({ eventId, initial, mode = 'full', canEditSaleStart = true, payout, organizer, draftKey = null, onDone, onCancel }) {
  const toast = useToast()
  const editing = eventId != null
  const locked = editing && mode === 'limited'
  // payout / organizer: hồ sơ đã lưu của Ban tổ chức (GET /organizer/me) → điền sẵn bước 1 (khối BTC); bước 4 chỉ xem tài khoản
  const fresh = () => {
    const first = { step: 0, maxSeen: editing ? STEPS.length - 1 : 0 }
    if (initial) return { ...first, d: draftFromForm(initial, organizer) }
    const saved = draftFromForm({}, organizer)
    return { ...first, d: { ...emptyDraft(), organizer: saved.organizer } }
  }
  // w = { d, step, maxSeen } — một khối để lưu / khôi phục bản nháp cùng lúc
  const draft = useDraftState(draftKey, fresh, { session: editing })
  const w = draft.value
  const d = mergeDraft(w.d)
  const step = Math.min(Math.max(Number(w.step) || 0, 0), STEPS.length - 1)
  const maxSeen = Math.max(Number(w.maxSeen) || 0, step)
  const setW = draft.set
  const setD = (fn) => setW((x) => ({ ...x, d: fn(mergeDraft(x.d)) }))
  const setStep = (i) => setW((x) => ({ ...x, step: i }))
  const setMaxSeen = (fn) => setW((x) => ({ ...x, maxSeen: fn(x.maxSeen) }))
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const root = useRef(null)
  // Biểu mẫu dài: ô sai thường nằm ngoài màn hình → cuộn tới ô sai đầu tiên và đặt con trỏ vào đó
  useEffect(() => {
    if (!Object.keys(errors).length) return
    const el = root.current?.querySelector('[data-error], [role=alert]')
    el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    el?.closest('label')?.querySelector('input, select, textarea')?.focus({ preventScroll: true })
  }, [errors])
  const [maps, setMaps] = useState([])

  // Nhóm sơ đồ đã có người mua → khoá ô giá (zones: hạng = khu, cần sơ đồ để biết khu thuộc nhóm nào)
  const { map: initialMap } = useMap(initial?.layout === 'zones' || initial?.layout === 'mixed' ? initial.mapId : null)
  const soldGroups = useMemo(() => {
    const sold = (initial?.tiers || []).filter((t) => t.sold > 0).map((t) => t.id)
    if (initial?.layout === 'zones' || initial?.layout === 'mixed') {
      const groupOf = Object.fromEntries((initialMap?.zones || []).map((z) => [z.id, z.group]))
      return new Set(sold.map((id) => groupOf[id] ?? (initial.layout === 'mixed' ? id : null)).filter(Boolean))
    }
    return new Set(sold)
  }, [initial, initialMap])

  const set = (patch) => setD((x) => ({ ...x, ...patch }))
  const check = (i) => {
    if (i === 3) return editing || payout ? {} : { payout: 'Cần có tài khoản nhận tiền trước khi gửi sàn duyệt' }
    return validateStep(i, d, { maps })
  }
  const go = (i) => {
    setErrors({})
    setStep(i)
    setMaxSeen((m) => Math.max(m, i))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const next = () => {
    const e = check(step)
    setErrors(e)
    if (Object.keys(e).length) return
    go(step + 1)
  }

  const submit = async () => {
    for (let i = 0; i < STEPS.length; i += 1) {
      const e = check(i)
      if (Object.keys(e).length) {
        setStep(i)
        setErrors(e)
        return
      }
    }
    setBusy(true)
    setServerError('')
    try {
      const body = buildPayload(d)
      let savedId = eventId
      if (editing) {
        const { event } = await api(`/organizer/events/${eventId}`, { method: 'PATCH', body })
        forgetEventDetail(eventId)
        toast(`Đã lưu thay đổi “${event.title}”`)
      } else {
        const { event } = await api('/organizer/events', { method: 'POST', body })
        savedId = event.id
        toast(`Đã gửi “${event.title}” cho sàn duyệt`)
      }
      // Bảng câu hỏi có API riêng (PUT thay cả danh sách): chỉ gửi khi BTC đã sửa; sự kiện phải lưu xong trước để có mã
      if (d.questions) {
        try {
          await saveEventQuestions(savedId, toPayload(d.questions))
        } catch (err) {
          if (editing) {
            setServerError(err.message) // giữ nguyên bản nháp để BTC sửa lại (vd. câu đã có người trả lời không xoá được)
            setStep(2)
            return
          }
          toast(`Đã gửi sự kiện nhưng chưa lưu được bảng câu hỏi (${err.message}). Bạn có thể sửa lại sau.`)
        }
      }
      draft.clear()
      onDone()
    } catch (err) {
      setServerError(err.message)
      setStep(stepOfError(err.message))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setBusy(false)
    }
  }

  const quit = () => {
    draft.clear()
    onCancel()
  }
  const same = (a, b) => JSON.stringify(buildPayload(a)) === JSON.stringify(buildPayload(b))
  const cancel = () => (d.questions || !same(d, mergeDraft(fresh().d)) ? setAsking(true) : quit())

  const last = step === STEPS.length - 1
  const actions = (
    <>
      <Button
        variant="light"
        onClick={cancel}
        disabled={busy}
      >
        Huỷ
      </Button>
      {editing && (
        <Button variant="accent" onClick={submit} disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
        </Button>
      )}
    </>
  )

  return (
    <div ref={root} className="space-y-6">
      {asking && <DiscardDialog onStay={() => setAsking(false)} onDiscard={quit} />}
      <Stepper current={step} done={(i) => i < maxSeen || (editing && i !== step)} reachable={(i) => i <= maxSeen} onPick={go} actions={actions} />
      <ErrorBox message={serverError} />
      {draft.restored && (
        <p className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-line bg-bg px-3 py-2.5 text-sm">
          <span>{editing ? 'Đã khôi phục các thay đổi bạn chưa lưu.' : 'Đã khôi phục phần bạn đang điền dở.'}</span>
          <button
            type="button"
            className="font-bold underline underline-offset-2 hover:text-danger"
            onClick={() => {
              setErrors({})
              draft.reset(fresh())
            }}
          >
            {editing ? 'Bỏ thay đổi chưa lưu' : 'Xoá và làm lại từ đầu'}
          </button>
        </p>
      )}
      {locked && (
        <p className="rounded-sm border border-line bg-bg px-3 py-2.5 text-sm">
          Sự kiện đã được duyệt: không đổi được tên, danh mục, hình thức, nơi tổ chức, ngày giờ diễn và kiểu bán vé; giá của loại vé đã có người mua bị khoá.
          Vẫn sửa được ảnh, địa chỉ, giới thiệu, số lượng (không thấp hơn số đã bán), tối đa mỗi đơn, giờ đóng bán và điều khoản.
        </p>
      )}

      {step === 0 && <StepInfo d={d} set={set} errors={errors} locked={locked} />}
      {step === 1 && <StepTickets d={d} set={set} errors={errors} locked={locked} soldGroups={soldGroups} onMaps={setMaps} />}
      {step === 2 && <StepSettings d={d} set={set} errors={errors} canEditSaleStart={canEditSaleStart} editing={editing} eventId={eventId ?? null} />}
      {step === 3 && <StepPayout payout={payout} error={errors.payout} />}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-line pt-5">
        <Button variant="light" size="lg" onClick={() => go(step - 1)} disabled={step === 0 || busy}>
          <ArrowLeft className="size-4" /> Quay lại
        </Button>
        {last ? (
          !editing && (
            <Button variant="accent" size="lg" onClick={submit} disabled={busy}>
              {busy ? 'Đang gửi…' : 'Gửi sàn duyệt'}
            </Button>
          )
        ) : (
          <Button variant="accent" size="lg" onClick={next} disabled={busy}>
            Tiếp tục <ArrowRight className="size-4" />
          </Button>
        )}
      </div>
    </div>
  )
}
