import { useParams } from 'react-router-dom'
import { PREVIEWS } from './previews'

/** /__dev/:name — chỉ dựng khi chạy `npm run dev` (xem AppRoutes) */
export default function DevPreview() {
  const { name } = useParams()
  const Preview = PREVIEWS[name]
  if (!Preview) return <p className="p-6">Không có trang xem thử “{name}”. Có: {Object.keys(PREVIEWS).join(', ')}</p>
  return <Preview />
}