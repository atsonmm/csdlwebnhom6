import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '@/services/api'
import AuthModal from '../components/auth/AuthModal'
import MailNotice from '../components/auth/MailNotice'

export const AuthContext = createContext(null)

/** Đọc ?reset=<token> trên URL (liên kết đặt lại mật khẩu) */
const readResetToken = () => (typeof window === 'undefined' ? null : new URL(window.location.href).searchParams.get('reset'))

/**
 * Trạng thái đăng nhập toàn trang (lấy từ máy chủ qua cookie phiên) + modal tài khoản.
 * - user        : { id, name, email, phone } | null
 * - ready       : đã kiểm tra phiên với máy chủ xong chưa
 * - openAuth(v) : 'login' | 'register' | 'forgot'
 * - requireAuth(fn): chạy fn nếu đã đăng nhập, nếu chưa thì mở modal và tự chạy fn sau khi đăng nhập
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)
  const [resetToken] = useState(readResetToken)
  const [view, setView] = useState(() => (resetToken ? 'reset' : null))
  const [mailedTo, setMailedTo] = useState(null) // email của tài khoản vừa tạo, đã được gửi thư đầu tiên
  const pending = useRef(null)

  // Xoá ?reset= khỏi thanh địa chỉ để token không nằm lại trong lịch sử trình duyệt
  useEffect(() => {
    if (!resetToken) return
    const url = new URL(window.location.href)
    url.searchParams.delete('reset')
    window.history.replaceState(window.history.state, '', url)
  }, [resetToken])

  useEffect(() => {
    let alive = true
    api('/auth/me')
      .then((d) => alive && setUser(d.user))
      .catch(() => {})
      .finally(() => alive && setReady(true))
    return () => {
      alive = false
    }
  }, [])

  /** Gọi sau khi API đăng nhập / đăng ký thành công. mailed: máy chủ vừa gửi thư chào mừng (chỉ với tài khoản mới) */
  const login = useCallback((u, mailed) => {
    setUser(u)
    setMailedTo(mailed ? u.email : null)
    setView(null)
    const next = pending.current
    pending.current = null
    if (next) setTimeout(next, 0)
  }, [])

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' })
    } finally {
      setUser(null)
      setMailedTo(null)
    }
  }, [])

  const closeAuth = useCallback(() => {
    pending.current = null
    setView(null)
  }, [])

  const requireAuth = useCallback(
    (fn) => {
      if (user) return fn()
      pending.current = fn
      setView('login')
    },
    [user],
  )

  /** Cập nhật thông tin người dùng đang đăng nhập (sau khi sửa trang cá nhân) */
  const updateUser = useCallback((u) => setUser(u), [])

  const value = useMemo(
    () => ({ user, ready, openAuth: setView, closeAuth, login, logout, requireAuth, updateUser }),
    [user, ready, closeAuth, login, logout, requireAuth, updateUser],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
      <AuthModal view={view} resetToken={resetToken} onViewChange={setView} onClose={closeAuth} onSuccess={login} />
      <MailNotice email={mailedTo} onClose={() => setMailedTo(null)} />
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
