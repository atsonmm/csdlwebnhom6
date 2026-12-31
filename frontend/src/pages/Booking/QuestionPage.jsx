import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { TextField } from '@/components/auth/fields'
import LoginGate from '@/components/auth/LoginGate'
import CheckoutFrame from '@/components/booking/CheckoutFrame'
import Button from '@/components/common/Button'
import Container from '@/components/common/Container'
import { useToast } from '@/components/common/Toast'
import { useAuth } from '@/context/AuthProvider'
import { useCheckout } from '@/hooks/useCheckout'
import { getQuestions, saveAnswers } from '@/services/checkout'
import { TERMS_QUESTION, buyerErrors, missingAnswers } from './buyerFields'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/utils'
import { usePageTitle } from '@/hooks/usePageTitle'

const mark = (q) => (q.required ? <span className="text-danger"> *</span> : null)

/** Một câu hỏi theo loại: consent = ô đồng ý, choice = chọn một, multi = chọn nhiều, text = điền câu trả lời */
function Question({ q, value, onChange }) {
  if (q.kind === 'consent') {
    return (
      <div>
        <label className="flex cursor-pointer items-start gap-3 text-sm font-semibold">
          <input type="checkbox" className="mt-0.5 size-5 accent-ok" checked={value === 'true'} onChange={(e) => onChange(e.target.checked ? 'true' : '')} />
          <span>{q.label}{mark(q)}</span>
        </label>
        {q.help && <p className="ml-8 mt-1 text-xs text-muted">{q.help}</p>}
      </div>
    )
  }
  if (q.kind === 'multi') {
    const picked = Array.isArray(value) ? value : []
    const toggle = (o) => onChange(q.options.filter((x) => (x === o ? !picked.includes(o) : picked.includes(x)))) // giữ thứ tự lựa chọn
    return (
      <fieldset>
        <legend className="text-sm font-semibold">{q.label}{mark(q)}</legend>
        {q.help && <p className="mt-1 text-xs text-muted">{q.help}</p>}
        <div className="mt-2 md:space-y-1">
          {q.options.map((o) => (
            <label key={o} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm md:min-h-8">
              <input type="checkbox" className="size-4 accent-ok" checked={picked.includes(o)} onChange={() => toggle(o)} />
              {o}
            </label>
          ))}
        </div>
      </fieldset>
    )
  }
  if (q.kind === 'choice') {
    return (
      <fieldset>
        <legend className="text-sm font-semibold">{q.label}{mark(q)}</legend>
        {q.help && <p className="mt-1 text-xs text-muted">{q.help}</p>}
        <div className="mt-2 md:space-y-1">
          {q.options.map((o) => (
            <label key={o} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm md:min-h-8">
              <input type="radio" name={q.id} className="size-4 accent-ok" checked={value === o} onChange={() => onChange(o)} />
              {o}
            </label>
          ))}
        </div>
      </fieldset>
    )
  }
  return (
    <div>
      <label htmlFor={`q-${q.id}`} className="text-sm font-semibold">{q.label}{mark(q)}</label>
      {q.help && <p className="mt-1 text-xs text-muted">{q.help}</p>}
      <textarea
        id={`q-${q.id}`}
        rows={3}
        maxLength={500}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-2 w-full rounded-sm border border-line bg-white p-3 text-sm outline-none focus:border-accent"
      />
    </div>
  )
}

/** Bước Bảng câu hỏi: /dat-ve/:orderId/cau-hoi — người nhận vé + câu hỏi do ban tổ chức dựng; lưu vào đơn đang giữ chỗ */
export default function QuestionPage() {
  const { t } = useTranslation()
  usePageTitle(t('Bảng câu hỏi'))
  const { orderId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { user, ready } = useAuth()
  const co = useCheckout(orderId)
  const { hold } = co
  const [questions, setQuestions] = useState(null)
  const [buyer, setBuyer] = useState(null)
  const [answers, setAnswers] = useState(null)
  const [dirty, setDirty] = useState({}) // ô nào đã được sửa → mới hiện lỗi của ô đó
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!hold || buyer) return
    setBuyer(hold.buyer || { name: user?.name || '', email: user?.email || '', phone: user?.phone || '' })
    setAnswers({ ...hold.answers })
  }, [hold, buyer, user])

  const isResale = hold?.kind === 'resale'
  useEffect(() => {
    if (!hold?.slug) return undefined
    if (isResale) {
      setQuestions([]) // vé bán lại: BTC không hỏi người mua lại, chỉ có thông tin người nhận vé
      return undefined
    }
    let alive = true
    getQuestions(hold.slug).then((q) => alive && setQuestions(q)).catch((err) => alive && toast(err.message))
    return () => {
      alive = false
    }
  }, [hold?.slug, isResale, toast])

  if (!ready) return <Container className="py-20 text-center text-sm text-muted">{t('Đang tải…')}</Container>
  if (!user) return <Container className="py-10"><LoginGate title={t('Đăng nhập để tiếp tục đặt vé')} desc={t('Đơn giữ chỗ gắn với tài khoản của bạn.')} /></Container>

  const loaded = questions && buyer && answers
  const asked = (questions || []).filter((q) => q.id !== TERMS_QUESTION)
  const errors = loaded ? buyerErrors(buyer) : {}
  const missing = loaded ? missingAnswers(asked, answers) : []
  const blocked = !loaded || saving || missing.length > 0 || Object.values(errors).some(Boolean)

  // Nút Tiếp tục đang khoá: nói rõ còn thiếu ô nào
  const FIELD = { name: t('Họ và tên'), email: t('Email nhận vé'), phone: t('Số điện thoại') }
  const lacking = loaded ? [...missing.map((q) => q.label), ...Object.keys(FIELD).filter((k) => errors[k]).map((k) => FIELD[k])] : []

  const setField = (k) => (e) => {
    setBuyer((b) => ({ ...b, [k]: e.target.value }))
    setDirty((d) => ({ ...d, [k]: true }))
  }

  const save = async () => {
    setSaving(true)
    try {
      const filled = Object.fromEntries(Object.entries(answers).filter(([, v]) => (Array.isArray(v) ? v.length > 0 : v.trim())))
      const next = await saveAnswers(orderId, {
        buyer: { name: buyer.name.trim(), email: buyer.email.trim(), phone: buyer.phone.trim() },
        // Máy chủ cần câu điều khoản mới nhận bảng câu hỏi; ô tích bắt buộc ở bước Thanh toán mới là lúc khách đồng ý
        answers: questions.length > asked.length ? { ...filled, [TERMS_QUESTION]: 'true' } : filled,
      })
      co.setHold(next)
      navigate(`/dat-ve/${orderId}/thanh-toan`)
    } catch (err) {
      toast(err.message)
      if (err.status === 409 || err.status === 410) co.reload() // hết hạn → useCheckout đưa về trang chọn vé
    } finally {
      setSaving(false)
    }
  }

  return (
    <CheckoutFrame
      co={co}
      step={2}
      action={
        <>
        <Button variant="accent" size="lg" className="w-full" disabled={blocked} onClick={save}>
          {saving ? t('Đang lưu…') : t('Tiếp tục')}
        </Button>
        {lacking.length > 0 && <p className="mt-2 text-xs text-muted">{t('Còn thiếu')}: {lacking.join(', ')}</p>}
        </>
      }
    >
      <section className="rounded-sm border border-line bg-surface p-5 sm:p-6">
        <h2 className="font-display text-xl font-medium">{isResale || (loaded && !asked.length) ? t('Thông tin người nhận vé') : t('Bảng câu hỏi')}</h2>
        {!loaded ? (
          <p className="mt-4 text-sm text-muted">{t('Đang tải câu hỏi…')}</p>
        ) : (
          <div className="mt-5 space-y-6">
            {asked.map((q) => (
              <Question key={q.id} q={q} value={answers[q.id] ?? ''} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} />
            ))}
            <div className={cn('grid gap-4 sm:grid-cols-2', asked.length > 0 && 'border-t-2 border-dashed border-line pt-6')}>
              {asked.length > 0 && <h3 className="font-display text-lg font-medium sm:col-span-2">{t('Thông tin nhận vé')}</h3>}
              <TextField showLabel className="sm:col-span-2" label={t('Họ và tên')} autoComplete="name" maxLength={80} value={buyer.name} onChange={setField('name')} error={dirty.name && errors.name} />
              <TextField showLabel label={t('Email nhận vé')} type="email" autoComplete="email" value={buyer.email} onChange={setField('email')} error={dirty.email && errors.email} />
              <TextField showLabel label={t('Số điện thoại')} type="tel" autoComplete="tel" value={buyer.phone} onChange={setField('phone')} error={dirty.phone && errors.phone} />
            </div>
          </div>
        )}
      </section>
    </CheckoutFrame>
  )
}
