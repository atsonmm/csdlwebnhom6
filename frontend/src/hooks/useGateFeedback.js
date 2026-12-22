import { useCallback, useRef, useState } from 'react'

const KEY = 'gate.feedback'

/** Mẫu rung (ms): hợp lệ 1 nhịp ngắn, đã soát 2 nhịp, lỗi 3 nhịp dài */
export const VIBRATION = { 'checked-in': [80], already: [120, 80, 120], error: [200, 80, 200, 80, 200] }

/** Âm báo: tần số (Hz), độ dài (s), khoảng nghỉ trước nốt (s) */
const TONES = {
  'checked-in': [{ f: 880, d: 0.12, gap: 0 }],
  already: [{ f: 660, d: 0.1, gap: 0 }, { f: 660, d: 0.1, gap: 0.08 }],
  error: [{ f: 220, d: 0.4, gap: 0 }],
}

const read = () => {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

/**
 * Phản hồi khi soát vé: rung (nếu máy hỗ trợ — iOS Safari thì không) + âm báo bằng WebAudio.
 * Bật sẵn; tắt/bật lưu ở localStorage['gate.feedback'] ("on" | "off").
 */
export function useGateFeedback() {
  const [enabled, setEnabledState] = useState(read)
  const audio = useRef(null)

  const setEnabled = useCallback((value) => {
    setEnabledState(value)
    try {
      localStorage.setItem(KEY, value ? 'on' : 'off')
    } catch {
      /* bỏ qua: chế độ riêng tư */
    }
  }, [])

  const beep = (kind) => {
    const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
    if (!Ctx) return
    try {
      audio.current ??= new Ctx()
      const ctx = audio.current
      ctx.resume?.()
      let t = ctx.currentTime
      for (const { f, d, gap } of TONES[kind] || []) {
        t += gap
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.frequency.value = f
        gain.gain.value = 0.15
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(t)
        osc.stop(t + d)
        t += d
      }
    } catch {
      /* không phát được âm: vẫn còn màu và rung */
    }
  }

  const play = useCallback(
    (kind) => {
      if (!enabled) return
      try {
        navigator.vibrate?.(VIBRATION[kind])
      } catch {
        /* thiết bị không cho rung */
      }
      beep(kind)
    },
    [enabled],
  )

  return { enabled, setEnabled, play }
}