import { render } from '@testing-library/react'
import jsQR from 'jsqr'
import { describe, expect, it } from 'vitest'

import QrCode from './QrCode'

/** Dựng lại ảnh điểm từ SVG (mỗi ô = SCALE px) rồi GIẢI MÃ bằng một bộ đọc QR độc lập (jsQR) */
const SCALE = 8

function decode(svg) {
  const [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number)
  const width = w * SCALE
  const height = h * SCALE
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  for (const r of svg.querySelectorAll('g rect')) {
    const x0 = Number(r.getAttribute('x')) * SCALE
    const y0 = Number(r.getAttribute('y')) * SCALE
    const rw = Number(r.getAttribute('width')) * SCALE
    const rh = Number(r.getAttribute('height')) * SCALE
    for (let y = y0; y < y0 + rh; y++) {
      for (let x = x0; x < x0 + rw; x++) {
        const i = (y * width + x) * 4
        data[i] = data[i + 1] = data[i + 2] = 0
      }
    }
  }
  return jsQR(data, width, height)?.data ?? null
}

describe('QrCode', () => {
  it.each(['K7QF-29XM', 'L0AB-CDEF', 'T001-0001'])('mã hoá đúng mã vé %s — bộ đọc QR giải ra nguyên chuỗi', (code) => {
    const { container } = render(<QrCode value={code} />)
    const svg = container.querySelector('svg')
    expect(svg.getAttribute('aria-label')).toBe(`Mã QR vé ${code}`)
    expect(decode(svg)).toBe(code)
  })

  it('mã khác nhau cho hình khác nhau, cùng mã cho cùng hình', () => {
    const a = render(<QrCode value="K7QF-29XM" />).container.innerHTML
    const b = render(<QrCode value="K7QF-29XM" />).container.innerHTML
    const c = render(<QrCode value="K7QF-29XN" />).container.innerHTML
    expect(a).toBe(b)
    expect(a).not.toBe(c)
  })
})
