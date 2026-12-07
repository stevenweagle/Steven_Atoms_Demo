import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function hasSnake(dir) {
  try {
    return fs.existsSync(path.join(dir, 'snake.html'))
  } catch {
    return false
  }
}

function templatesDir() {
  const roots = [
    process.env.LAMBDA_TASK_ROOT,
    process.cwd(),
    __dirname,
    path.resolve(__dirname, '..'),
    path.resolve(__dirname, '../..'),
  ].filter(Boolean)
  const candidates = []
  for (const root of roots) {
    candidates.push(path.resolve(root, 'templates'))
    candidates.push(path.resolve(root, 'netlify', 'functions', 'templates'))
  }
  const found = candidates.find((dir) => hasSnake(dir))
  if (found) return found
  for (const root of roots) {
    let entries = []
    try {
      entries = fs.readdirSync(root, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const asTemplates = path.join(root, entry.name)
      const nested = path.join(asTemplates, 'templates')
      if (entry.name === 'templates' && hasSnake(asTemplates)) return asTemplates
      if (hasSnake(nested)) return nested
    }
  }
  throw new Error(`templates_not_found: ${candidates.join(' | ')}`)
}

function readTemplate(name) {
  return fs.readFileSync(path.join(templatesDir(), name), 'utf8')
}

export function pickTemplate(prompt = '', exampleId) {
  const p = `${exampleId || ''} ${prompt}`.toLowerCase()
  if (exampleId === 'ledger' || /记账|账本|ledger|expense|收支/.test(p)) {
    return { template_id: 'ledger', html: readTemplate('ledger.html'), title: '简易记账本' }
  }
  if (exampleId === 'trade-shop' || /外贸|独立站|询盘|b2b|export shop|店铺/.test(p)) {
    return { template_id: 'trade-shop', html: readTemplate('trade-shop.html'), title: '外贸独立站店铺' }
  }
  if (exampleId === 'ppt' || /ppt|幻灯|演示稿|slides|powerpoint/.test(p)) {
    return { template_id: 'ppt', html: readTemplate('ppt.html'), title: '产品介绍 PPT' }
  }
  if (exampleId === 'snake' || /贪吃蛇|snake/.test(p)) {
    return { template_id: 'snake', html: readTemplate('snake.html'), title: '贪吃蛇小游戏' }
  }
  if (exampleId === 'mortgage' || /房贷|月供|抵押|mortgage|loan/.test(p)) {
    return { template_id: 'mortgage', html: readTemplate('mortgage.html'), title: '房贷月供计算器' }
  }
  if (exampleId === 'profile' || /主页|个人站|landing|portfolio|简历/.test(p)) {
    return { template_id: 'profile', html: readTemplate('profile.html'), title: '个人主页' }
  }
  return { template_id: 'counter', html: readTemplate('counter.html'), title: '互动小工具' }
}

export function buildStages(prompt) {
  const short = (prompt || '你的想法').trim().slice(0, 48)
  return [
    { id: 'planner', role: 'Planner', message: `理解需求：${short}`, status: 'done' },
    { id: 'product', role: 'Product', message: '收敛范围：单页可运行应用 + 基础交互', status: 'done' },
    { id: 'engineer', role: 'Engineer', message: '生成单页 HTML 应用…', status: 'done' },
    { id: 'reviewer', role: 'Reviewer', message: '检查可运行性与基础交互', status: 'done' },
    { id: 'publisher', role: 'Publisher', message: '预览已就绪', status: 'done' },
  ]
}
