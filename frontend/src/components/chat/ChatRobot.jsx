/* Bạn robot của chatbot, vẽ theo bản thiết kế "robot ló đầu". Mọi nét mặt dùng chung đầu, chỉ thay phần trong màn hình. */

const LIGHT = '#fffdf7'
const line = { stroke: LIGHT, strokeWidth: 6.5, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }

const FACES = {
  calm: (
    <>
      <rect className="chat-eye" x="91" y="101" width="15" height="24" rx="7.5" fill={LIGHT} />
      <rect className="chat-eye" x="134" y="101" width="15" height="24" rx="7.5" fill={LIGHT} />
      <path d="M110 130q10 9 20 0" {...line} strokeWidth="5" />
    </>
  ),
  happy: (
    <>
      <path d="M88 117q10-16 21 0M131 117q10-16 21 0" {...line} />
      <path d="M106 126h28q-3 15-14 15t-14-15z" fill={LIGHT} />
    </>
  ),
  pressed: (
    <>
      <path d="M89 106l15 8-15 8M151 106l-15 8 15 8" {...line} />
      <path d="M111 132q9 7 18 0" {...line} />
    </>
  ),
  surprised: (
    <g fill={LIGHT}>
      <circle cx="98" cy="112" r="11" />
      <circle cx="142" cy="112" r="11" />
      <circle cx="120" cy="135" r="6.5" />
    </g>
  ),
  thinking: (
    <g fill={LIGHT}>
      <circle cx="95" cy="116" r="8" />
      <circle cx="120" cy="116" r="8" />
      <circle cx="145" cy="116" r="8" />
    </g>
  ),
}

/** face: calm | happy | pressed | surprised | thinking. peek: chỉ cái đầu, để ló sau khung chat (không có đuôi bong bóng) */
export default function ChatRobot({ face = 'calm', peek = false, className }) {
  return (
    <svg viewBox={peek ? '10 6 220 244' : '20 6 200 200'} aria-hidden="true" data-face={face} className={className} overflow="visible">
      <path d="M46 122C44 34 196 34 194 122" stroke="#d9487f" strokeWidth="15" fill="none" strokeLinecap="round" />
      <path d="M46 118C46 32 194 32 194 118" stroke="#ff7bac" strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M120 62V30" stroke="#9a78e6" strokeWidth="7" strokeLinecap="round" />
      <circle cx="120" cy="24" r="11" fill="#ff7bac" />
      <circle cx="116" cy="20" r="3.5" fill="#fff" />
      <rect x="48" y="62" width="144" height="118" rx="50" fill="#9a78e6" />
      <rect x="48" y="58" width="144" height="113" rx="50" fill="#c4a8ff" />
      <rect x="64" y="80" width="112" height="72" rx="34" fill="#14251d" />
      <path d="M78 104q5-14 22-15" stroke="#fff" strokeOpacity="0.35" strokeWidth="5" strokeLinecap="round" fill="none" />
      {FACES[face]}
      <rect x="27" y="94" width="32" height="58" rx="16" fill="#d9487f" />
      <rect x="27" y="90" width="32" height="56" rx="16" fill="#ff7bac" />
      <rect x="181" y="94" width="32" height="58" rx="16" fill="#d9487f" />
      <rect x="181" y="90" width="32" height="56" rx="16" fill="#ff7bac" />
      {!peek && <path d="M96 178l-16 24 42-22z" fill="#9a78e6" />}
    </svg>
  )
}

/** Hai bàn tay bám lên mép trên khung chat */
export function RobotPaws({ className }) {
  return (
    <svg viewBox="0 0 220 36" aria-hidden="true" className={className}>
      <rect x="6" width="44" height="34" rx="17" fill="#c4a8ff" />
      <rect x="170" width="44" height="34" rx="17" fill="#c4a8ff" />
      <path d="M21 18v14M35 18v14M185 18v14M199 18v14" stroke="#9a78e6" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  )
}
