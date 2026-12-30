import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '@/services/api'

const SCRIPT = 'https://accounts.google.com/gsi/client'
let scriptPromise = null

/** Nạp thư viện nút Google một lần; lỗi mạng thì lần mở sau thử lại */
function loadGoogle() {
  scriptPromise ??= new Promise((resolve, reject) => {
    const el = document.createElement('script')
    el.src = SCRIPT
    el.async = true
    el.onload = () => resolve(window.google)
    el.onerror = () => {
      el.remove()
      scriptPromise = null
      reject(new Error('google'))
    }
    document.head.append(el)
  })
  return scriptPromise
}

/**
 * Nút "Đăng nhập bằng Google" chính thức. Máy chủ chưa đặt GOOGLE_CLIENT_ID hoặc không tải được thư viện → không hiện gì.
 * onCredential(idToken): gọi khi người dùng chọn xong tài khoản Google.
 */
export default function GoogleSignIn({ onCredential }) {
  const { t, i18n } = useTranslation()
  const box = useRef(null)
  const callback = useRef(onCredential)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    callback.current = onCredential
  }, [onCredential])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const { googleClientId } = await api('/auth/config')
        if (!googleClientId || !alive) return
        const google = await loadGoogle()
        if (!alive || !box.current) return
        google.accounts.id.initialize({ client_id: googleClientId, callback: (r) => callback.current(r.credential) })
        google.accounts.id.renderButton(box.current, {
          theme: 'filled_blue',
          size: 'large',
          text: 'signin_with',
          logo_alignment: 'left',
          width: Math.min(box.current.parentElement.clientWidth || 320, 400),
          locale: i18n.language,
        })
        setReady(true)
      } catch {
        // không có nút Google thì vẫn đăng nhập bằng mật khẩu được
      }
    })()
    return () => {
      alive = false
    }
  }, [i18n.language])

  return (
    <div className={ready ? 'mt-5' : undefined}>
      {ready && (
        <p className="mb-4 flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{t('Hoặc')}</p>
      )}
      <div ref={box} className="flex justify-center" />
    </div>
  )
}
