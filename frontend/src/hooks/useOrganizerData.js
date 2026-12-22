import { useCallback, useEffect, useState } from 'react'
import { api } from '@/services/api'

const REFRESH_MS = 15000

/**
 * Bàn làm việc Ban tổ chức: GET /organizer/me + /organizer/stats (song song), tự làm mới mỗi 15 giây
 * để hoá đơn mới "in" ra. → { data, stats, error, reload }
 */
export function useOrganizerData(days = 7) {
  const [state, setState] = useState({ data: null, stats: null, error: '' })

  const reload = useCallback(
    () =>
      Promise.all([api('/organizer/me'), api(`/organizer/stats?days=${days}`)])
        .then(([data, stats]) => setState({ data, stats, error: '' }))
        .catch((err) => setState((s) => ({ ...s, error: err.message }))),
    [days],
  )

  useEffect(() => {
    reload()
    const t = setInterval(reload, REFRESH_MS)
    return () => clearInterval(t)
  }, [reload])

  return { ...state, reload }
}
