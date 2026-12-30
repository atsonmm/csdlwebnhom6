import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import FilterResults from '@/components/sections/FilterResults'
import { categories } from '@/constants/navigation'
import { usePageTitle } from '@/hooks/usePageTitle'
import { readEventFilter } from '@/utils/eventFilter'

/** Danh sách sự kiện theo bộ lọc trên địa chỉ: /su-kien?danh-muc=nhac-song | /su-kien?q=da+lat — F5, gửi link và Back đều giữ kết quả */
export default function EventListPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { category, query } = readEventFilter(params)
  const cat = categories.find((c) => c.id === category)
  usePageTitle(cat ? t(cat.label) : query && t('Kết quả cho “{{query}}”', { query }))
  if (!category && !query) return <Navigate to="/" replace />
  return <FilterResults category={category} query={query} onClear={() => navigate('/')} />
}
