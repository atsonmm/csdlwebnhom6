/* Đọc fixture JSON chụp từ API FastAPI thật (sinh bằng scripts/capture-fixtures.mjs) */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures')

export const fixture = (name) => JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8'))
