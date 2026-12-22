/* Chạy máy chủ API FastAPI (backend/) bằng Python trong backend/.venv.
     node scripts/dev-api.mjs          → phát triển: http://localhost:8000, tự nạp lại khi sửa code
     node scripts/dev-api.mjs --prod   → chạy thật: ENV=prod, phục vụ luôn bản build dist/ (chạy `npm run build` trước)
   Dùng đường dẫn tuyệt đối nên chạy được cả khi thư mục dự án có dấu cách / tiếng Việt. */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const backend = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'backend')
const python = process.platform === 'win32' ? join(backend, '.venv', 'Scripts', 'python.exe') : join(backend, '.venv', 'bin', 'python')
if (!existsSync(python)) {
  console.error(`Chưa có môi trường Python: ${python}\nXem backend/README.md (mục 2) để tạo .venv và cài thư viện.`)
  process.exit(1)
}

const prod = process.argv.includes('--prod')
const port = process.env.PORT || '8000'
const args = ['-m', 'uvicorn', 'app.main:app', '--port', port, ...(prod ? ['--host', '0.0.0.0'] : ['--reload', '--reload-dir', 'app'])]
const child = spawn(python, args, {
  cwd: backend,
  stdio: 'inherit',
  env: { ...process.env, ...(prod ? { ENV: 'prod' } : {}), PYTHONUTF8: '1' },
})
child.on('exit', (code) => process.exit(code ?? 0))
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig))
