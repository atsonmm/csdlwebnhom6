import { useEffect, useRef, useState } from 'react'
import { ArrowUp, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '@/services/api'
import { slugPath } from '@/utils/eventFormat'
import { formatK } from '@/utils/format'
import { cn } from '@/utils/utils'
import ChatRobot, { RobotPaws } from '@/components/chat/ChatRobot'
import { useDragToEdge } from '@/components/chat/useDragToEdge'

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

/** Nút hỏi nhanh → câu gửi cho chatbot */
const QUICK = [
  { label: 'Tra đơn', ask: 'Đơn của tôi thế nào rồi?' },
  { label: 'Vé sắp diễn', ask: 'Vé của tôi sắp diễn có gì?' },
  { label: 'Tìm sự kiện', ask: 'Có sự kiện nào hay?' },
]
const INVITED = 'ticketnow-chat-da-mo' // đã mở chat trong phiên này: thôi hiện lời mời
const invitedBefore = () => {
  try {
    return sessionStorage.getItem(INVITED) === '1'
  } catch {
    return false
  }
}

/** Thẻ sự kiện dưới câu trả lời (máy chủ chỉ gửi sự kiện có thật) */
function EventCard({ event: e, onGo }) {
  const { t } = useTranslation()
  const d = new Date(e.start)
  return (
    <div className="flex items-center gap-3.5 rounded-[26px] bg-[#efe7ff] p-4">
      <div className="flex h-[74px] w-[66px] shrink-0 flex-col items-center justify-center rounded-[18px] bg-[#c4a8ff]">
        <span className="font-display text-[34px] font-medium leading-9">{d.getDate()}</span>
        <span className="text-[13px] leading-[17px]">{t('Th {{n}}', { n: d.getMonth() + 1 })}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{e.title}</p>
        <p className="text-[13px] leading-[19px] text-[#4f4a5e]">{e.city} · {t('Từ')} {formatK(e.minPrice / 1000)}</p>
        <Link to={`${slugPath(e.slug)}#ve`} onClick={onGo} className="mt-2 inline-flex h-11 items-center rounded-[22px] bg-[#ff7bac] px-5 text-sm font-bold text-ink hover:bg-[#ff92bb]">
          {t('Lấy vé')}
        </Link>
      </div>
    </div>
  )
}

/**
 * Chatbot nổi: bạn robot đứng ở mép màn hình, kéo đi được, thả ra thì về mép gần nhất; mở ra thì robot ló đầu sau khung chat.
 * Gọi POST /api/chatbot; quyền theo phiên đăng nhập (máy chủ kiểm soát).
 * Gửi kèm tối đa 4 lượt trước để chatbot hiểu ngữ cảnh. `mode`: "ai" (mô hình Claude) | "offline" (bộ luật dự phòng).
 */
export default function ChatWidget() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [turns, setTurns] = useState([])
  const [unread, setUnread] = useState(0) // câu trả lời về lúc khung chat đang đóng
  const [invited, setInvited] = useState(invitedBefore)
  const [hover, setHover] = useState(false)
  const [pressed, setPressed] = useState(false)
  const { boxRef, pos, dragging, handlers, onKeyDown, wasDragged } = useDragToEdge({ lockHeight: open })
  const listRef = useRef(null)
  const panelRef = useRef(null)
  const robotRef = useRef(null)
  const isOpen = useRef(false)
  const left = pos.side === 'left'

  useEffect(() => {
    listRef.current?.scrollTo?.({ top: listRef.current.scrollHeight })
  }, [turns, busy, open])

  const toggle = (next) => {
    isOpen.current = next
    setOpen(next)
    setHover(false)
    setPressed(false)
    if (next) {
      setUnread(0)
      setInvited(true)
      try {
        sessionStorage.setItem(INVITED, '1')
      } catch {
        /* không lưu được thì lời mời hiện lại, không sao */
      }
    }
    // nút vừa bấm biến mất → đưa con trỏ bàn phím sang phần thay thế nó
    requestAnimationFrame(() => (next ? panelRef : robotRef).current?.focus({ preventScroll: true }))
  }

  async function ask(question) {
    const message = question.trim()
    if (!message || busy) return
    const history = turns
      .filter((m) => !m.error)
      .slice(-MAX_HISTORY)
      .map(({ role, content }) => ({ role, content: content.slice(0, MAX_TURN) }))
    setTurns((cur) => [...cur, { role: 'user', content: message }])
    setBusy(true)
    try {
      const r = await api('/chatbot', { method: 'POST', body: { message, history } })
      setTurns((cur) => [...cur, { role: 'assistant', content: r.reply, tools: r.tools ?? [], events: r.events ?? [], mode: r.mode }])
    } catch (err) {
      setTurns((cur) => [...cur, { role: 'assistant', content: err.message, error: true }])
    } finally {
      setBusy(false)
      if (!isOpen.current) setUnread((n) => n + 1)
    }
  }
  const send = (e) => {
    e.preventDefault()
    if (busy || !text.trim()) return
    ask(text)
    setText('')
  }
  // Điện thoại: khung chat che gần hết trang nên bấm "Lấy vé" thì đóng lại
  const go = () => window.innerWidth < 640 && toggle(false)

  const box = { ref: boxRef, 'data-side': pos.side, style: { [pos.side]: 'var(--chat-edge)', '--chat-bottom': `${pos.bottom}px` } }

  if (!open) {
    const face = pressed && !dragging ? 'pressed' : busy ? 'thinking' : unread ? 'surprised' : hover || dragging ? 'happy' : 'calm'
    return (
      <div {...box} className="chat-fab fixed z-40">
        <button
          ref={robotRef}
          type="button"
          {...handlers}
          onPointerDown={(e) => {
            setPressed(true)
            handlers.onPointerDown(e)
          }}
          onPointerUp={(e) => {
            setPressed(false)
            handlers.onPointerUp(e)
          }}
          onPointerCancel={(e) => {
            setPressed(false)
            handlers.onPointerCancel(e)
          }}
          onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)}
          onPointerLeave={() => setHover(false)}
          onKeyDown={onKeyDown}
          onClick={() => !wasDragged() && toggle(true)}
          aria-expanded={false}
          aria-label={unread ? `${t('Mở trợ lý TicketNow')}, ${t('{{n}} tin mới', { n: unread })}` : t('Mở trợ lý TicketNow')}
          title={t('Bấm để chat, giữ và kéo để dời chỗ')}
          className={cn(
            'relative block size-16 touch-none select-none rounded-[28px] outline-offset-8 outline-accent focus-visible:outline-4 sm:size-[84px]',
            dragging ? 'cursor-grabbing' : 'cursor-pointer',
          )}
        >
          <span className={cn('block size-full origin-bottom transition-transform duration-150', dragging ? 'scale-110' : pressed ? 'scale-y-90' : hover && 'scale-[1.08]')}>
            <ChatRobot face={face} className={cn('block size-full', !dragging && 'chat-bob')} />
          </span>
          {unread > 0 && (
            <span aria-hidden className="absolute -right-1 top-0 grid size-6 place-items-center rounded-full bg-danger text-xs font-bold text-white ring-2 ring-bg">{unread}</span>
          )}
        </button>
        {!dragging && (!invited || hover) && (
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute top-0 whitespace-nowrap rounded-[19px] bg-white px-4 py-2.5 text-sm font-semibold text-ink shadow-lg sm:text-base',
              left ? 'left-full ml-2.5 rounded-bl-[5px]' : 'right-full mr-2.5 rounded-br-[5px]',
            )}
          >
            {t('Tìm vé giúp bạn nhé?')}
          </span>
        )}
      </div>
    )
  }

  return (
    <div {...box} data-open className="chat-fab fixed z-40 w-[min(380px,calc(100vw-2*var(--chat-edge)))]">
      <div {...handlers} title={t('Giữ và kéo để dời chỗ')} className={cn('mx-auto h-(--chat-head) w-[calc(var(--chat-head)*1.279)] touch-none select-none', dragging ? 'cursor-grabbing' : 'cursor-grab')}>
        <ChatRobot peek face={busy ? 'thinking' : dragging ? 'happy' : 'calm'} className="block w-full" />
      </div>
      <section
        ref={panelRef}
        tabIndex={-1}
        aria-label={t('Trợ lý TicketNow')}
        onKeyDown={(e) => e.key === 'Escape' && toggle(false)}
        className="relative flex h-[min(560px,calc(100dvh-var(--chat-min)-var(--chat-head)-1rem))] flex-col gap-3 rounded-[36px] bg-white p-5 text-[15px] leading-[22px] text-ink shadow-xl outline-none"
      >
        <RobotPaws className="pointer-events-none absolute left-1/2 top-[calc(var(--chat-head)*-0.081)] w-[calc(var(--chat-head)*1.279)] -translate-x-1/2" />
        <button type="button" onClick={() => toggle(false)} aria-label={t('Đóng khung chat')} className="absolute right-3 top-3 grid size-11 place-items-center rounded-full hover:bg-bg">
          <X aria-hidden className="size-5" />
        </button>
        <h2 className={cn('mt-4 pr-10 font-display font-medium tracking-tight', turns.length ? 'text-[22px] leading-7' : 'text-[33px] leading-[37px]')}>
          {t('Ê, cuối tuần')} {!turns.length && <br />}{t('đi quẩy không?')}
        </h2>

        <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain" aria-live="polite">
          {turns.length === 0 && <p>{t('Xin chào! Mình có thể giúp tra đơn, vé sắp diễn, tìm sự kiện và xem còn vé không.')}</p>}
          {turns.map((m, i) => {
            if (m.role === 'user') {
              return <p key={i} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-[22px] rounded-br-[6px] bg-accent px-4 py-2.5 text-white">{m.content}</p>
            }
            const sources = [...new Set((m.tools ?? []).map((n) => SOURCE_LABELS[n]).filter(Boolean))]
            return (
              <div key={i} className="space-y-2">
                <p className={cn('whitespace-pre-wrap break-words', m.error && 'rounded-[22px] bg-danger/10 px-4 py-2.5 text-danger')}>{m.content}</p>
                {(m.events ?? []).map((e) => <EventCard key={e.slug} event={e} onGo={go} />)}
                {!m.error && (
                  <p className="text-xs text-muted">
                    {sources.length > 0 && `${t('Nguồn')}: ${sources.map((s) => t(s)).join(', ')} · `}
                    {m.mode === 'ai' ? t('Trợ lý AI') : t('Trả lời tự động')}
                  </p>
                )}
              </div>
            )
          })}
          {busy && <p className="text-muted">{t('Đang trả lời…')}</p>}
        </div>

        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {QUICK.map((q) => (
            <button key={q.label} type="button" disabled={busy} onClick={() => ask(t(q.ask))} className="h-11 shrink-0 whitespace-nowrap rounded-[22px] border border-[#a794cc] px-3 text-sm font-semibold hover:bg-[#f6f2ff] disabled:opacity-50">
              {t(q.label)}
            </button>
          ))}
        </div>
        <form onSubmit={send} className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_LEN}
            placeholder={t('Nhập câu hỏi…')}
            aria-label={t('Nhập câu hỏi…')}
            className="h-[50px] min-w-0 flex-1 rounded-[25px] border border-[#a794cc] bg-[#f6f2ff] px-4 text-base outline-none focus:border-accent"
          />
          <button type="submit" disabled={busy || !text.trim()} aria-label={t('Gửi')} className="grid size-[50px] shrink-0 place-items-center rounded-full bg-accent text-white hover:bg-accent-hover disabled:opacity-50">
            <ArrowUp aria-hidden className="size-[22px]" />
          </button>
        </form>
      </section>
    </div>
  )
}
