/**
 * Regression: every template × every preset must change HTML (CRLF-safe).
 * Run: node --experimental-strip-types scripts/check-iterate-all.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { applyMockIterate, ITERATE_ACTIONS } = await import(
  pathToFileURL(path.join(root, 'src/lib/mockIterate.ts')).href
)

const files = {
  snake: 'snake.html',
  ledger: 'ledger.html',
  'trade-shop': 'trade-shop.html',
  ppt: 'ppt.html',
  mortgage: 'mortgage.html',
  profile: 'profile.html',
  counter: 'counter.html',
}

let failed = 0
for (const [templateId, file] of Object.entries(files)) {
  const raw = fs.readFileSync(path.join(root, 'templates', file), 'utf8')
  const crlf = raw.includes('\r\n') ? raw : raw.replace(/\n/g, '\r\n')
  for (const action of ITERATE_ACTIONS[templateId]) {
    const once = applyMockIterate(crlf, action, templateId, action)
    if (!once.ok) {
      console.error(`FAIL ${templateId}.${action}: first apply unsupported`)
      failed += 1
      continue
    }
    const normalized = crlf.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    if (once.html === normalized) {
      console.error(`FAIL ${templateId}.${action}: first apply made no change`)
      failed += 1
      continue
    }
    const twice = applyMockIterate(once.html, action, templateId, action)
    if (!twice.ok) {
      console.error(`FAIL ${templateId}.${action}: second apply should stay ok (idempotent)`)
      failed += 1
      continue
    }
    console.log(`ok ${templateId}.${action}`)
  }
}

const snake = fs.readFileSync(path.join(root, 'templates/snake.html'), 'utf8')
assert.equal(applyMockIterate(snake, '蛇身变绿', 'snake').ok, true)
assert.equal(applyMockIterate(snake, '改成紫色外星文', 'snake').ok, false)

if (failed) {
  console.error(`failed:${failed}`)
  process.exit(1)
}
console.log('iterate-all-ok')
