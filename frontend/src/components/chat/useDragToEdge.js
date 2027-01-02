import { useLayoutEffect, useRef, useState } from 'react'

const KEY = 'ticketnow-chat-cho-dung'
const START = { side: 'right', bottom: 24 }
const SLOP = 6 // nhích ít hơn chừng này vẫn là bấm, không phải kéo
const STEP = 48 // một lần bấm phím mũi tên lên / xuống

function load() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY))
    if (['left', 'right'].includes(p?.side) && Number.isFinite(p.bottom)) return { side: p.side, bottom: p.bottom }
  } catch {
    /* trình duyệt chặn lưu trữ hoặc dữ liệu hỏng: về chỗ mặc định */
  }
  return START
}

/**
 * Kéo thả một khối position: fixed: đi theo ngón tay / chuột, thả ra thì trượt về mép trái hoặc phải gần hơn, giữ độ cao lúc thả.
 * Nhớ chỗ đứng cho lần mở trang sau. Giới hạn trên / dưới nằm ở CSS (.chat-fab) nên đổi cỡ cửa sổ không bị rơi ra ngoài.
 * boxRef: khối được dời. lockHeight: chỉ đổi bên, giữ độ cao cũ (khung chat đang mở).
 */
export function useDragToEdge({ lockHeight = false } = {}) {
  const boxRef = useRef(null)
  const drag = useRef(null)
  const dropped = useRef(null)
  const justDragged = useRef(false)
  const [pos, setPos] = useState(load)
  const [dragging, setDragging] = useState(false)

  const place = (next) => {
    const box = boxRef.current
    dropped.current = box?.getBoundingClientRect() ?? null
    if (box) box.style.translate = ''
    setPos(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      /* không lưu được thì lần sau về chỗ mặc định */
    }
  }

  // Chỗ mới đã vẽ xong: trượt từ chỗ vừa thả về đó
  useLayoutEffect(() => {
    const from = dropped.current
    const box = boxRef.current
    dropped.current = null
    if (!from || !box?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const to = box.getBoundingClientRect()
    const x = pos.side === 'left' ? from.left - to.left : from.right - to.right
    box.animate([{ translate: `${x}px ${from.bottom - to.bottom}px` }, { translate: '0px 0px' }], { duration: 260, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.15)' })
  }, [pos])

  const follow = (e) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < SLOP) return
    if (!d.moved) {
      d.moved = true
      setDragging(true)
    }
    boxRef.current.style.translate = `${dx}px ${dy}px`
  }

  const finish = (e) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    if (e.type === 'pointerup') follow(e) // thả nhanh: lần di chuột cuối có thể chưa tới chỗ thả
    drag.current = null
    if (!d.moved) return
    justDragged.current = true
    setTimeout(() => {
      justDragged.current = false // trình duyệt bắn click ngay sau khi thả; quá lúc đó thì là bấm thật
    }, 0)
    const r = boxRef.current.getBoundingClientRect()
    setDragging(false)
    place({
      side: r.left + r.width / 2 < window.innerWidth / 2 ? 'left' : 'right',
      bottom: lockHeight ? pos.bottom : Math.round(Math.max(0, window.innerHeight - r.bottom)),
    })
  }

  const handlers = {
    onPointerDown: (e) => {
      if (e.button || drag.current) return
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
      e.currentTarget.setPointerCapture?.(e.pointerId)
    },
    onPointerMove: follow,
    onPointerUp: finish,
    onPointerCancel: finish,
  }

  /** Dời bằng phím mũi tên cho người không dùng chuột */
  const onKeyDown = (e) => {
    const next = {
      ArrowLeft: { ...pos, side: 'left' },
      ArrowRight: { ...pos, side: 'right' },
      ArrowUp: { ...pos, bottom: Math.min(pos.bottom + STEP, window.innerHeight) },
      ArrowDown: { ...pos, bottom: Math.max(pos.bottom - STEP, 0) },
    }[e.key]
    if (!next) return
    e.preventDefault()
    place(next)
  }

  return { boxRef, pos, dragging, handlers, onKeyDown, wasDragged: () => justDragged.current }
}
