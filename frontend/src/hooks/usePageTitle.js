import { useEffect } from 'react'

const SITE_TITLE = 'TicketNow — Vé concert, sân khấu & sự kiện'

/** Tên trang trên tab trình duyệt: "Tên trang · TicketNow". Chưa có tên (đang tải) thì giữ nguyên; rời trang thì trả về tên chung. */
export function usePageTitle(title) {
  useEffect(() => {
    if (!title) return undefined
    document.title = `${title} · TicketNow`
    return () => {
      document.title = SITE_TITLE
    }
  }, [title])
}
