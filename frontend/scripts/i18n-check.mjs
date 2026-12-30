/**
 * Kiểm tra bản dịch: liệt kê các câu tiếng Việt trong mã nguồn (khu khách) chưa có trong src/i18n/en.json,
 * và các khóa en.json không còn dùng. Chạy: npm run i18n:check
 * Bỏ qua Ban tổ chức / Quản trị / chính sách dài (giữ tiếng Việt).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const VI = /[ăâđêôơưáàảãạéèẻẽẹíìỉĩịóòỏõọúùủũụýỳỷỹỵấầẩẫậắằẳẵặếềểễệốồổỗộớờởỡợứừửữựĂÂĐÊÔƠƯÁÀẢÃẠÉÈẺẼẸÍÌỈĨỊÓÒỎÕỌÚÙỦŨỤÝỲỶỸỴẤẦẨẪẬẮẰẲẴẶẾỀỂỄỆỐỒỔỖỘỚỜỞỠỢỨỪỬỮỰ]/
const SKIP = [/[\\/]dev[\\/]/, /[\\/]pages[\\/](Organizer|Admin)[\\/]/, /constants[\\/]policies/, /[\\/]layout[\\/](Access|DashboardShell)/, /\.test\./, /[\\/]test[\\/]/, /Fixtures/, /utils[\\/](dashboard|status)\.js/, /widgets\.jsx/, /i18n[\\/]/]
const en = JSON.parse(readFileSync('src/i18n/en.json', 'utf8'))

function walk(d, out = []) {
  for (const n of readdirSync(d)) {
    const p = join(d, n)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.jsx?$/.test(n) && !SKIP.some((r) => r.test(p))) out.push(p)
  }
  return out
}

const used = new Set()
const missing = new Map()
const STR = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g
for (const f of walk('src')) {
  let inBlock = false
  readFileSync(f, 'utf8').split(/\r?\n/).forEach((line, i) => {
    const tr = line.trim()
    if (inBlock) { if (tr.includes('*/')) inBlock = false; return }
    if (tr.startsWith('/*') && !tr.includes('*/')) { inBlock = true; return }
    if (tr.startsWith('//') || tr.startsWith('*') || tr.startsWith('/*') || tr.startsWith('{/*')) return
    const code = line.replace(/\s\/\/.*$/, '')
    for (const m of code.matchAll(STR)) {
      let s = m[1] ?? m[2] ?? m[3]
      if (m[3] !== undefined) s = s.replace(/\$\{([^}]*)\}/g, (_, e) => `{{${e.trim().split('.').pop()}}}`)
      s = s.replace(/\\'/g, "'").replace(/\\n/g, '\n')
      if (!VI.test(s) || /\btr?x?\(|aria-label\^=|get\w+\(\)/.test(s)) continue
      used.add(s)
      if (!(s in en) && !missing.has(s)) missing.set(s, `${f.replace(/\\/g, '/')}:${i + 1}`)
    }
    for (const m of code.matchAll(/JSX_TEXT_NEVER/g)) void m
  })
}
// chữ nằm trong JSX (giữa thẻ) đã được bọc t('…') nên đã khớp ở trên
const unused = Object.keys(en).filter((k) => !used.has(k))
if (missing.size) {
  console.log(`Thiếu bản dịch EN (${missing.size}):`)
  for (const [k, where] of missing) console.log(`  ${where}  ${JSON.stringify(k)}`)
}
if (unused.length) console.log(`\nKhóa chưa thấy dạng t('…') trong mã (${unused.length}) — chỉ để tham khảo, KHÔNG tự xoá (nhiều khóa được gọi gián tiếp qua t(item.label)):\n  ` + unused.slice(0, 40).map((k) => JSON.stringify(k)).join('\n  '))
process.exitCode = missing.size ? 1 : 0

