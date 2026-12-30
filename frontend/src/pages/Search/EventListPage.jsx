import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import FilterResults from '@/components/sections/FilterResults'
import { categories } from '@/constants/navigation'
import { usePageTitle } from '@/hooks/usePageTitle'
import { eventListPath, readEventFilter } from '@/utils/eventFilter'

/** Danh sách sự kiện: /su-kien = tất cả; lọc theo địa chỉ: /su-kien?danh-muc=nhac-song | /su-kien?q=da+lat — F5, gửi link và Back đều giữ kết quả */
export default function EventListPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const filter = readEventFilter(params)
  const { category, query } = filter
  const cat = categories.find((c) => c.id === category)
  usePageTitle(cat ? t(cat.label) : query ? t('Kết quả cho “{{query}}”', { query }) : t('Tất cả sự kiện'))
  // Đổi bộ lọc hay thứ tự → về phần đầu danh sách. Gõ ngày và "Xem thêm" thì thay địa chỉ tại chỗ, còn lại mỗi lần chọn là một bước Back
  const change = (patch) => navigate(eventListPath({ ...filter, page: 1, ...patch }), { replace: ['from', 'to', 'page'].some((k) => k in patch) })
  return <FilterResults category={category} query={query} filter={filter} onFilter={change} onClear={() => navigate('/su-kien')} />
}
