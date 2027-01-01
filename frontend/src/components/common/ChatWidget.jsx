import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '@/services/api'

const MAX_LEN = 300
const MAX_HISTORY = 4 // ít hơn mức máy chủ nhận (6) để đỡ tốn token
const MAX_TURN = 500 // khớp giới hạn lịch sử của máy chủ

/** Tên công cụ của chatbot → nhãn nguồn dữ liệu hiển thị dưới câu trả lời (IX.4: phải chỉ ra nguồn dùng trả lời) */
const SOURCE_LABELS = {
  my_orders: 'Đơn hàng của bạn',
  order_status: 'Đơn hàng của bạn',
  upcoming_tickets: 'Vé của bạn',
  search_events: 'Danh sách sự kiện',
  event_availability: 'Vé còn lại của sự kiện',
  revenue_summary: 'Báo cáo doanh thu',
  policy: 'Chính sách của sàn',
}

/** Câu trả lời của AI hay dùng **đậm** kiểu Markdown → hiện thành chữ đậm. Dựng phần tử React, không chèn HTML thô. */
function renderBold(text) {
  return text.split(/\*\*([^*\n]+)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))
}

/**
 * Chatbot nổi góc phải dưới. Gọi POST /api/chatbot; quyền theo phiên đăng nhập (máy chủ kiểm soát).
 * Gửi kèm tối đa 4 lượt trước để chatbot hiểu ngữ cảnh. `mode`: "ai" (mô hình Claude) | "offline" (bộ luật dự phòng).
 */
export default function ChatWidget() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [turns, setTurns] = useState([])
  const listRef = useRef(null)

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [turns, busy, open])

  async function send(e) {
    e.preventDefault()
    const message = text.trim()
    if (!message || busy) return
    const history = turns
      .filter((m) => !m.error)
      .slice(-MAX_HISTORY)
      .map(({ role, content }) => ({ role, content: content.slice(0, MAX_TURN) }))
    setTurns((cur) => [...cur, { role: 'user', content: message }])
    setText('')
    setBusy(true)
    try {
      const r = await api('/chatbot', { method: 'POST', body: { message, history } })
      setTurns((cur) => [...cur, { role: 'assistant', content: r.reply, tools: r.tools ?? [], mode: r.mode }])
    } catch (err) {
      setTurns((cur) => [...cur, { role: 'assistant', content: err.message, error: true }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="chat-fab fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3">
      {open && (
        <section
          aria-label={t('Trợ lý TicketNow')}
          className="flex h-[min(32rem,calc(100dvh-6rem))] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-sm border border-line bg-white shadow-xl"
        >
          <header className="flex items-center justify-between bg-accent px-4 py-3 text-white">
            <h2 className="text-base font-semibold">{t('Trợ lý TicketNow')}</h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t('Đóng khung chat')}
              className="rounded px-2 text-xl leading-none hover:bg-white/20"
            >
              ×
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto p-3" aria-live="polite">
            {turns.length === 0 && (
              <p className="rounded-sm bg-bg p-3 text-sm text-ink/80">
                {t('Xin chào! Mình có thể giúp tra đơn, vé sắp diễn, tìm sự kiện và xem còn vé không.')}
              </p>
            )}
            {turns.map((m, i) => {
              const sources = [...new Set((m.tools ?? []).map((n) => SOURCE_LABELS[n]).filter(Boolean))]
              return (
                <div key={i} className={m.role === 'user' ? 'ml-auto max-w-[85%]' : 'max-w-[85%]'}>
                  <p
                    className={`whitespace-pre-wrap rounded-sm px-3 py-2 text-sm ${
                      m.role === 'user'
                        ? 'bg-accent text-white'
                        : m.error
                          ? 'bg-red-50 text-red-700'
                          : 'bg-bg text-ink'
                    }`}
                  >
                    {m.role === 'assistant' && !m.error ? renderBold(m.content) : m.content}
                  </p>
                  {m.role === 'assistant' && !m.error && (
                    <p className="mt-1 text-xs text-ink/60">
                      {sources.length > 0 && `${t('Nguồn')}: ${sources.map((s) => t(s)).join(', ')} · `}
                      {m.mode === 'ai' ? t('Trợ lý AI') : t('Trả lời tự động')}
                    </p>
                  )}
                </div>
              )
            })}
            {busy && <p className="text-sm text-ink/60">{t('Đang trả lời…')}</p>}
          </div>

          <form onSubmit={send} className="flex gap-2 border-t border-line p-3">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={MAX_LEN}
              placeholder={t('Nhập câu hỏi…')}
              aria-label={t('Nhập câu hỏi…')}
              className="min-w-0 flex-1 rounded-sm border border-line px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy || !text.trim()}
              className="rounded-sm bg-accent px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {t('Gửi')}
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? t('Đóng khung chat') : t('Mở trợ lý TicketNow')}
        className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-xl text-white shadow-lg hover:opacity-90"
      >
        {open ? '×' : '💬'}
      </button>
    </div>
  )
}
