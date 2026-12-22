#!/usr/bin/env node
/**
 * Kiểm tra giao diện điện thoại: mở từng tuyến ở các độ rộng 390 / 360 / 320 bằng Chrome không đầu (qua CDP),
 * giả lập màn hình cảm ứng (mobile, deviceScaleFactor 3) rồi đo:
 *   - tràn ngang (scrollWidth > innerWidth) và các phần tử vượt mép phải
 *   - phần tử bấm được nhỏ hơn 44×44 px (bỏ qua liên kết nằm trong đoạn văn)
 *   - ô nhập có chữ < 16px (iOS sẽ tự phóng to trang)
 *   - số phần tử chữ < 11px
 *
 *   node scripts/mobile-audit.mjs [--base http://localhost:5173] [--widths 390,360,320] [--routes /,/x] [--out file.md] [--strict] [--no-dev]
 *
 * Cần server dev đang chạy (npm run dev) để có API và các trang /__dev/*. Chỉ dùng Node 22+ (WebSocket có sẵn).
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const argv = process.argv.slice(2)
const arg = (name, def) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def
}
const flag = (name) => argv.includes(`--${name}`)

const BASE = arg('base', 'http://localhost:5173').replace(/\/$/, '')
const WIDTHS = arg('widths', '390,360,320').split(',').map(Number)
const OUT = arg('out', '')
const DEV_PAGES = ['tickets', 'checkout', 'gate', 'gate-green', 'gate-amber', 'gate-red', 'qr-sheet', 'manual-sheet']

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean)
  const found = candidates.find((p) => fs.existsSync(p))
  if (!found) throw new Error('Không tìm thấy Chrome/Edge. Đặt biến CHROME_PATH.')
  return found
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Biểu thức chạy trong trang: trả về số liệu đo */
const MEASURE = `(() => {
  const w = window.innerWidth
  const visible = (el) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0'
  }
  const desc = (el) => {
    const t = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').trim().replace(/\\s+/g, ' ').slice(0, 40)
    return el.tagName.toLowerCase() + (t ? ' "' + t + '"' : '')
  }
  const hidden = (el) => !!el.closest('[inert]')
  const inScroller = (el) => !!el.closest('[class*="overflow-x-auto"], .no-scrollbar, .swiper, [class*="overflow-x-scroll"]')
  const wide = [...document.querySelectorAll('body *')]
    .filter((e) => visible(e) && !hidden(e) && !inScroller(e) && e.getBoundingClientRect().right > w + 1 && getComputedStyle(e).position !== 'fixed')
    .slice(0, 8).map((e) => desc(e) + ' → ' + Math.round(e.getBoundingClientRect().right) + 'px')
  const sel = 'a[href], button, [role="button"], [role="tab"], select, textarea, input:not([type="hidden"])'
  const small = [...document.querySelectorAll(sel)].filter(visible).filter((e) => !hidden(e)).filter((e) => {
    if (e.tagName === 'A' && getComputedStyle(e).display === 'inline') return false
    if (e.matches('input[type="checkbox"], input[type="radio"]') && e.closest('label')) return false
    if (e.closest('.sr-only') || e.className?.toString().includes('sr-only')) return false
    const r = e.getBoundingClientRect()
    return r.width < 44 || r.height < 44
  }).slice(0, 40).map((e) => desc(e) + ' ' + Math.round(e.getBoundingClientRect().width) + '×' + Math.round(e.getBoundingClientRect().height))
  const smallCount = [...document.querySelectorAll(sel)].filter(visible).filter((e) => !hidden(e)).filter((e) => {
    if (e.tagName === 'A' && getComputedStyle(e).display === 'inline') return false
    if (e.matches('input[type="checkbox"], input[type="radio"]') && e.closest('label')) return false
    if (e.closest('.sr-only') || e.className?.toString().includes('sr-only')) return false
    const r = e.getBoundingClientRect()
    return r.width < 44 || r.height < 44
  }).length
  const inputs = [...document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]), select, textarea')]
    .filter(visible).filter((e) => !hidden(e)).filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => desc(e) + ' ' + getComputedStyle(e).fontSize)
  let tiny = 0
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const n = walker.currentNode
    if (n.textContent.trim().length > 1 && n.parentElement && visible(n.parentElement) && parseFloat(getComputedStyle(n.parentElement).fontSize) < 11) tiny++
  }
  return { width: w, overflowX: Math.max(0, document.documentElement.scrollWidth - w), wide, smallCount, small, inputs, tiny, title: document.title }
})()`

class Cdp {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    this.waiters = []
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)
      } else if (msg.method) {
        this.waiters = this.waiters.filter((w) => (w.method === msg.method ? (w.resolve(msg.params), false) : true))
      }
    })
  }
  send(method, params = {}) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  once(method, timeout = 15000) {
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(null), timeout)
      this.waiters.push({ method, resolve: (p) => (clearTimeout(t), resolve(p)) })
    })
  }
}

async function main() {
  const routes = arg('routes', '').split(',').filter(Boolean)
  if (!routes.length) {
    routes.push('/', '/chinh-sach/dieu-khoan-su-dung', '/khong-co-trang-nay')
    try {
      const home = await (await fetch(`${BASE}/api/home`)).json()
      const s = home.sections || home
      const first = (s.hero || s.catalog || [])[0]
      if (first?.slug) routes.splice(1, 0, `/su-kien/${first.slug}`)
    } catch {
      console.warn('! Không lấy được slug sự kiện từ /api/home — bỏ qua trang sự kiện')
    }
    if (!flag('no-dev')) routes.push(...DEV_PAGES.map((n) => `/__dev/${n}`))
  }

  const chrome = findChrome()
  const port = 9300 + Math.floor(Math.random() * 500)
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'mobile-audit-'))
  const proc = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' })
  const results = []
  try {
    let version
    for (let i = 0; i < 40 && !version; i++) {
      try {
        version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()
      } catch {
        await sleep(250)
      }
    }
    if (!version) throw new Error('Chrome không khởi động được')
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()
    const ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve)
      ws.addEventListener('error', reject)
    })
    const cdp = new Cdp(ws)
    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')
    for (const route of routes) {
      for (const width of WIDTHS) {
        await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 3, mobile: true })
        await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true })
        const loaded = cdp.once('Page.loadEventFired')
        await cdp.send('Page.navigate', { url: BASE + route })
        await loaded
        await sleep(1800)
        const r = await cdp.send('Runtime.evaluate', { expression: MEASURE, returnByValue: true })
        results.push({ route, width, ...(r.result?.value || { error: 'không đo được' }) })
        process.stdout.write('.')
      }
    }
    ws.close()
  } finally {
    proc.kill()
    try {
      fs.rmSync(profile, { recursive: true, force: true })
    } catch {
      /* tệp còn bị khoá, bỏ qua */
    }
  }
  process.stdout.write('\n')

  const total = { overflow: 0, small: 0, inputs: 0, tiny: 0 }
  let md = `# Báo cáo kiểm tra điện thoại\n\nCơ sở: ${BASE} · độ rộng: ${WIDTHS.join(', ')} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')}\n\n`
  md += '| Tuyến | Rộng | Tràn ngang | Vùng chạm < 44px | Ô nhập < 16px | Chữ < 11px |\n|---|---|---|---|---|---|\n'
  for (const r of results) {
    if (r.error) {
      md += `| ${r.route} | ${r.width} | lỗi | | | |\n`
      continue
    }
    if (r.overflowX > 0) total.overflow++
    total.small += r.smallCount
    total.inputs += r.inputs.length
    total.tiny += r.tiny
    md += `| ${r.route} | ${r.width} | ${r.overflowX ? '**+' + r.overflowX + 'px**' : '0'} | ${r.smallCount} | ${r.inputs.length} | ${r.tiny} |\n`
  }
  md += `\n**Tổng:** ${total.overflow} lần tràn ngang · ${total.small} vùng chạm nhỏ · ${total.inputs} ô nhập chữ nhỏ · ${total.tiny} đoạn chữ < 11px.\n\n## Chi tiết (độ rộng nhỏ nhất của mỗi tuyến)\n`
  const narrow = Math.min(...WIDTHS)
  for (const r of results.filter((x) => x.width === narrow && !x.error)) {
    if (!r.overflowX && !r.smallCount && !r.inputs.length) continue
    md += `\n### ${r.route} (${r.width}px)\n`
    if (r.wide.length) md += `- Vượt mép phải: ${r.wide.join('; ')}\n`
    if (r.small.length) md += `- Vùng chạm nhỏ (${r.smallCount}): ${r.small.join('; ')}\n`
    if (r.inputs.length) md += `- Ô nhập chữ nhỏ: ${r.inputs.join('; ')}\n`
  }
  console.log(md)
  if (OUT) fs.writeFileSync(path.resolve(OUT), md)
  if (flag('strict') && (total.overflow || total.small || total.inputs)) process.exit(1)
}

main().catch((err) => {
  console.error(err.message)
  process.exit(2)
})
