import { RefreshCw, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import Button from './Button'

/** Màn báo lỗi chung: thay cho trang trắng khi giao diện gặp lỗi. Dùng <a> thường vì router có thể cũng đã hỏng */
export default function CrashScreen({ onReload = () => window.location.reload() }) {
  const { t } = useTranslation()
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-4 py-10 text-ink">
      <div className="w-full max-w-lg">
        <p className="mb-6 text-center font-display text-3xl font-medium tracking-tight">
          Ticket<span className="text-accent">Now</span>
        </p>
        <div role="alert" className="flex rounded-sm border border-line bg-surface">
          <div className="min-w-0 flex-1 p-6 sm:p-8">
            <p className="text-[11px] font-semibold tracking-[0.1em] text-accent uppercase">{t('Lỗi hiển thị')}</p>
            <h1 className="mt-2 font-display text-3xl font-medium tracking-tight">{t('Trang này đang gặp trục trặc')}</h1>
            <p className="mt-2 text-sm text-muted">{t('Lỗi này từ phía TicketNow, không phải do bạn. Vé bạn đã mua không bị ảnh hưởng.')}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button variant="accent" onClick={onReload}>
                <RefreshCw className="size-4" /> {t('Tải lại trang')}
              </Button>
              <Button as="a" href="/" variant="light">
                {t('Về trang chủ')}
              </Button>
            </div>
          </div>
          <div className="relative hidden w-24 place-items-center border-l border-dashed border-line sm:grid">
            <span aria-hidden className="absolute -left-[13px] -top-[13px] size-6 rounded-full border border-line bg-bg" />
            <span aria-hidden className="absolute -bottom-[13px] -left-[13px] size-6 rounded-full border border-line bg-bg" />
            <TriangleAlert aria-hidden className="size-9 text-muted" />
          </div>
        </div>
      </div>
    </main>
  )
}
