import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import FilterResults from '@/components/sections/FilterResults'
import { categories } from '@/constants/navigation'
import { usePageTitle } from '@/hooks/usePageTitle'
import { readEventFilter } from '@/utils/eventFilter'

/** Danh sách sự kiện: /su-kien = tất cả; lọc theo địa chỉ: /su-kien?danh-muc=nhac-song | /su-kien?q=da+lat — F5, gửi link và Back đều giữ kết quả */
export default function EventListPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { category, query } = readEventFilter(params)
  const cat = categories.find((c) => c.id === category)
  usePageTitle(cat ? t(cat.label) : query ? t('Kết quả cho “{{query}}”', { query }) : t('Tất cả sự kiện'))
  return <FilterResults category={category} query={query} onClear={() => navigate('/su-kien')} />
}
