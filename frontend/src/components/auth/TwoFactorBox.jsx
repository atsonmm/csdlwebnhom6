import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextField } from '@/components/auth/fields'
import QrCode from '@/components/booking/QrCode'
import Button from '@/components/common/Button'
import { useToast } from '@/components/common/Toast'
import { api } from '@/services/api'

const post = (path, body) => api(`/admin/totp/${path}`, { method: 'POST', body })

/** Bật / tắt xác thực 2 lớp của tài khoản Quản trị: nhập mật khẩu → quét QR bằng ứng dụng Authenticator → nhập mã để bật */
export default function TwoFactorBox() {
  const { t } = useTranslation()
  const toast = useToast()
  const [enabled, setEnabled] = useState(null) // null: đang tải
  const [setup, setSetup] = useState(null) // { secret, uri } khi đang cài
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    api('/admin/totp')
      .then((d) => alive && setEnabled(d.enabled))
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [])

  const run = (fn) => async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await fn()
      setCode('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  const start = run(async () => {
    setSetup(await post('setup', { password }))
    setPassword('')
  })
  const enable = run(async () => {
    await post('enable', { code })
    setSetup(null)
    setEnabled(true)
    toast(t('Đã bật xác thực 2 lớp. Các thiết bị khác đã bị đăng xuất'))
  })
  const disable = run(async () => {
    await post('disable', { password, code })
    setPassword('')
    setEnabled(false)
    toast(t('Đã tắt xác thực 2 lớp'))
  })

  const passwordField = <TextField showLabel label={t('Mật khẩu hiện tại')} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
  const codeField = <TextField showLabel label={t('Mã 6 số trong ứng dụng')} inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} />

  return (
    <div className="max-w-sm space-y-4 text-sm">
      {error && <p role="alert" className="font-semibold text-danger">{t(error)}</p>}
      {enabled === null ? null : enabled ? (
        <form onSubmit={disable} className="space-y-4">
          <p className="font-semibold text-ok">{t('Đang bật: mỗi lần đăng nhập cần thêm mã trong ứng dụng.')}</p>
          {passwordField}
          {codeField}
          <Button type="submit" variant="light" disabled={busy || !password || !code}>{t('Tắt xác thực 2 lớp')}</Button>
        </form>
      ) : setup ? (
        <form onSubmit={enable} className="space-y-4">
          <p>{t('Quét mã này bằng Google Authenticator hoặc ứng dụng tương tự, rồi nhập mã 6 số.')}</p>
          <QrCode value={setup.uri} size={192} label={t('Mã QR cài xác thực 2 lớp')} />
          <p className="text-xs text-muted">{t('Không quét được? Nhập khoá này:')} <b className="break-all text-ink">{setup.secret}</b></p>
          {codeField}
          <Button type="submit" variant="accent" disabled={busy || !code}>{t('Bật xác thực 2 lớp')}</Button>
        </form>
      ) : (
        <form onSubmit={start} className="space-y-4">
          <p className="text-muted">{t('Kẻ gian biết mật khẩu cũng không đăng nhập được nếu thiếu mã trên điện thoại của bạn.')}</p>
          {passwordField}
          <Button type="submit" variant="dark" disabled={busy || !password}>{t('Cài xác thực 2 lớp')}</Button>
        </form>
      )}
    </div>
  )
}
