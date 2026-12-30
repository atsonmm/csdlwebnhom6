import { useAuth } from '@/context/AuthProvider'
import { ForbiddenScreen, FullLoader, SignInScreen } from '@/components/layout/Access'
import GateScreen from './GateScreen'
import { usePageTitle } from '@/hooks/usePageTitle'

/** /ban-to-chuc/soat-ve — màn hình soát vé toàn màn hình cho nhân viên cổng (tài khoản Ban tổ chức) */
export default function GatePage() {
  const { user, ready } = useAuth()
  usePageTitle('Soát vé')
  if (!ready) return <FullLoader />
  if (!user) return <SignInScreen badge="Soát vé" title="Đăng nhập để soát vé" desc="Dùng tài khoản Ban tổ chức của sự kiện." allowRegister={false} />
  if (user.role !== 'organizer') return <ForbiddenScreen title="Chỉ tài khoản Ban tổ chức được soát vé" desc="Đăng nhập bằng tài khoản Ban tổ chức đã tạo sự kiện." />
  return <GateScreen />
}

