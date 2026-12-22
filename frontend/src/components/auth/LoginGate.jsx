import { Lock } from 'lucide-react'
import Button from '@/components/common/Button'
import { useAuth } from '../../context/AuthProvider'
import { useTranslation } from 'react-i18next'

/** Khung yêu cầu đăng nhập cho các trang cần tài khoản */
export default function LoginGate({ title = 'Đăng nhập để tiếp tục', desc }) {
  const { t } = useTranslation()
  const { openAuth } = useAuth()
  return (
    <div className="mx-auto max-w-md rounded-sm border border-line bg-surface p-8 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-full border border-line bg-accent">
        <Lock className="size-6 text-white" />
      </span>
      <h1 className="mt-4 font-display text-2xl font-medium tracking-tight">{t(title)}</h1>
      {desc && <p className="mt-2 text-sm text-muted">{t(desc)}</p>}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Button variant="accent" onClick={() => openAuth('login')}>
          {t('Đăng nhập')}
        </Button>
        <Button variant="light" onClick={() => openAuth('register')}>
          {t('Tạo tài khoản')}
        </Button>
      </div>
    </div>
  )
}
