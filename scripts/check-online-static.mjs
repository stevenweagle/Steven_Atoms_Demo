/**
 * Static checks for the Netlify online path. No network, no Blobs package.
 * Run: node scripts/check-online-static.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
process.chdir(root)

const { requestPath, requestPathFromParts } = await import(
  pathToFileURL(path.join(root, 'server/netlify-api-path.mjs')).href
)
const { pickTemplate } = await import(pathToFileURL(path.join(root, 'server/generate.mjs')).href)
const { quoteGenerateCredits, quoteIterateCredits } = await import(
  pathToFileURL(path.join(root, 'server/billing.mjs')).href
)

function fakeReq(pathname, headers = {}) {
  return {
    url: `https://steven-atoms-demo.netlify.app${pathname}`,
    headers: {
      get(name) {
        return headers[name.toLowerCase()] || null
      },
    },
  }
}

const pathCases = [
  ['/api/health', '/api/health'],
  ['/api/projects', '/api/projects'],
  ['/api/projects/abc', '/api/projects/abc'],
  ['/api/workspaces', '/api/workspaces'],
  ['/api/workspaces/active', '/api/workspaces/active'],
  ['/api/billing', '/api/billing'],
  ['/api/billing/topup', '/api/billing/topup'],
  ['/api/generate', '/api/generate'],
  ['/api/reset', '/api/reset'],
  ['/.netlify/functions/api/projects', '/api/projects'],
  ['/.netlify/functions/api/health', '/api/health'],
  ['/.netlify/functions/api', '/api'],
]

for (const [input, expected] of pathCases) {
  const got = requestPath(fakeReq(input))
  assert.equal(got, expected, `path ${input} → ${got}, expected ${expected}`)
}

assert.equal(
  requestPath(
    fakeReq('/.netlify/functions/api/projects', {
      'x-nf-request-uri': '/api/projects',
    }),
  ),
  '/api/projects',
)

assert.equal(requestPathFromParts('/api/projects', []), '/api/projects')

const snake = pickTemplate('做一个贪吃蛇', 'snake')
assert.equal(snake.template_id, 'snake')
assert.match(snake.html, /canvas|snake/i)

const counter = pickTemplate('完全对不上的一句话xyz', '')
assert.equal(counter.template_id, 'counter')

for (const name of [
  'snake.html',
  'ledger.html',
  'trade-shop.html',
  'ppt.html',
  'mortgage.html',
  'profile.html',
  'counter.html',
]) {
  assert.ok(fs.existsSync(path.join(root, 'templates', name)), `missing ${name}`)
}

assert.ok(quoteGenerateCredits({ prompt: 'snake', templateId: 'snake' }) >= 6)
assert.ok(quoteIterateCredits({ instruction: '变绿' }) >= 2)

const apiSource = fs.readFileSync(path.join(root, 'netlify/functions/api.mjs'), 'utf8')
assert.match(apiSource, /export default/)
assert.match(apiSource, /path:\s*\[\s*['"]\/api\/\*['"]\s*\]/)
assert.doesNotMatch(apiSource, /export async function handler/)
assert.doesNotMatch(apiSource, /connectLambda/)

const blobSource = fs.readFileSync(path.join(root, 'server/blob-repo.mjs'), 'utf8')
assert.doesNotMatch(blobSource, /getStore\([^)]*consistency/)
assert.match(blobSource, /getStore\(['"]steven-atoms['"]\)/)

const toml = fs.readFileSync(path.join(root, 'netlify.toml'), 'utf8')
assert.match(toml, /external_node_modules\s*=\s*\[["']@netlify\/blobs["']\]/)
assert.match(toml, /included_files\s*=\s*\[["']templates\/\*\*["']\]/)
assert.doesNotMatch(toml, /from\s*=\s*["']\/api\/\*/)

for (const file of ['server/generate.mjs', 'server/store.mjs', 'server/billing.mjs']) {
  const src = fs.readFileSync(path.join(root, file), 'utf8')
  assert.doesNotMatch(src, /import\.meta\.url/, `${file} must not use module URL`)
  assert.doesNotMatch(src, /fileURLToPath/, `${file} must not use fileURLToPath`)
}

assert.ok(!fs.existsSync(path.join(root, 'server/module-dir.mjs')))
assert.ok(fs.existsSync(path.join(root, 'package-lock.json')))
const lock = fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8')
assert.match(lock, /node_modules\/@netlify\/blobs/)

console.log('online-static-ok')
