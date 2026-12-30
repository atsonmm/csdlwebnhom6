import { useEffect, useState } from 'react'
import { Check, MailCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/utils'

/** Thanh bước của trang thao tác tiền: labels = tên bước, at = bước đang làm (0, 1, 2) */
export function Steps({ labels, at }) {
  return (
    <ol className="flex items-center gap-2 border-b border-line pb-4 text-xs font-semibold">
      {labels.map((label, i) => (
        <li key={label} aria-current={i === at ? 'step' : undefined} className={cn('flex min-w-0 items-center gap-1.5', i < labels.length - 1 && 'flex-1', i > at && 'text-muted')}>
          <span className={cn('grid size-6 shrink-0 place-items-center rounded-full border tabular-nums', i < at ? 'border-ok bg-ok text-bg' : i === at ? 'border-ink bg-ink text-bg' : 'border-line')}>
            {i < at ? <Check className="size-3.5" aria-hidden /> : i + 1}
          </span>
          <span className={cn('whitespace-nowrap', i !== at && 'max-sm:sr-only')}>{label}</span>
          {i < labels.length - 1 && <span aria-hidden className="h-px min-w-3 flex-1 bg-line" />}
        </li>
      ))}
    </ol>
  )
}

/** Bảng thông tin để đọc lại trước khi xác nhận: rows = [[nhãn, giá trị]] */
export function Summary({ rows }) {
  return (
    <dl className="divide-y divide-line rounded-sm border border-line bg-white px-4 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-4 py-2.5">
          <dt className="shrink-0 text-muted">{k}</dt>
          <dd className="min-w-0 text-right font-semibold break-words tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** Bước nhập mã 6 số vừa gửi qua email. sent = codeSent của máy chủ { email, expiresIn, resendIn, devCode? } */
export function CodeStep({ sent, code, onCode, error, busy, onResend }) {
  const { t } = useTranslation()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [sent])
  const passed = Math.max(0, Math.floor((now - sent.at) / 1000)) // tính từ lúc gửi: lùi bước rồi quay lại vẫn đúng giờ
  const left = Math.max(0, sent.expiresIn - passed)
  const wait = Math.max(0, sent.resendIn - passed)
  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2.5 text-sm">
        <MailCheck className="mt-0.5 size-5 shrink-0 text-ok" aria-hidden />
        <span>
          {t('Mã 6 số đã được gửi tới')} <b className="break-all">{sent.email}</b>. {t('Không thấy thư thì xem thêm mục Thư rác.')}
        </span>
      </p>
      <label className="block">
        <span className="mb-1.5 block text-sm font-bold">{t('Mã xác nhận')}</span>
        <input
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(e) => onCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="000000"
          aria-invalid={Boolean(error)}
          className="h-16 w-full rounded-sm border border-line bg-white text-center text-3xl! font-semibold tracking-[0.35em] tabular-nums outline-none transition placeholder:text-ink/20 focus:border-accent aria-invalid:border-danger"
        />
        {error && (
          <span role="alert" className="mt-1.5 block text-sm font-semibold text-danger">
            {error}
          </span>
        )}
      </label>
      <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm">
        <p className={left ? 'text-muted' : 'font-semibold text-danger'}>{left ? t('Mã còn hiệu lực {{time}}', { time: clock(left) }) : t('Mã đã hết hạn')}</p>
        <button type="button" disabled={busy || wait > 0} onClick={onResend} className="min-h-11 font-semibold text-accent underline underline-offset-4 disabled:text-muted disabled:no-underline">
          {wait ? t('Gửi lại sau {{s}} giây', { s: wait }) : t('Gửi lại mã')}
        </button>
      </div>
      <p className="border-t border-line pt-3 text-sm text-muted">{t('Không đưa mã cho bất kỳ ai, kể cả người tự xưng là nhân viên TicketNow.')}</p>
      {sent.devCode && <p className="text-xs text-muted">Máy phát triển chưa bật email, mã là {sent.devCode}</p>}
    </div>
  )
}

/**
 * Thao tác tiền hai lần gọi: send() không mã → máy chủ kiểm điều kiện rồi gửi mã; send(mã) → làm thật.
 * key = nội dung mã đang xác nhận (số tiền, tài khoản…): đổi nội dung thì mã cũ thôi dùng được (live = false).
 * onSent() khi mã đầu tiên vừa gửi; onDone(kết quả) khi đã làm xong; onError(err) khi lỗi KHÔNG thuộc bước nhập mã.
 */
export function useMoneyCode({ key, send, onSent, onDone, onError }) {
  const [sent, setSent] = useState(null)
  const [code, setCodeRaw] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const live = sent?.key === key
  const run = async (extra, atCode) => {
    setBusy(true)
    setError('')
    try {
      const r = await send(extra)
      setBusy(false)
      if (!r?.codeSent) return onDone(r)
      setSent({ ...r.codeSent, key, at: Date.now() })
      setCodeRaw('')
      if (!atCode) onSent()
    } catch (err) {
      setBusy(false)
      if (atCode && err.status !== 409) return setError(err.message)
      if (err.status === 409) setSent(null)
      onError(err)
    }
  }
  return {
    live,
    busy,
    ready: code.length === 6,
    // lùi lại xem rồi đi tiếp mà không đổi gì: dùng tiếp mã đã gửi, không gửi thêm thư
    request: () => (live && Date.now() - sent.at < sent.expiresIn * 1000 ? onSent() : run({}, false)),
    confirm: () => run({ code }, true),
    step: { sent, code, error, busy, onCode: (v) => { setCodeRaw(v); setError('') }, onResend: () => run({}, true) },
  }
}
