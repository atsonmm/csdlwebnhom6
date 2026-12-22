import { useApiQuery } from './useOrgOrders'

/** Báo cáo doanh thu: from, to, eventId, groupBy (Ban tổ chức: /organizer/reports, Admin: /admin/reports) */
export const useOrgReport = (params, path = '/organizer/reports') => useApiQuery(path, params)
