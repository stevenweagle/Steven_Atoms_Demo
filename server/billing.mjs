import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createId, ensureDataFile, listWorkspaces, getProject, saveProject } from './store.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dataDir = path.resolve(__dirname, '../data')
const billingFile = path.join(dataDir, 'billing.json')

/**
 * Mock tariff (Demo-only):
 * - generate: 6 base + template weight + prompt length surcharge (cap 16)
 * - iterate:  2 base + instruction length surcharge (cap 6)
 * - topup:    positive credit (income), not tied to a project
 */
const TEMPLATE_WEIGHT = {
  snake: 3,
  ledger: 2,
  'trade-shop': 4,
  ppt: 3,
  mortgage: 2,
  profile: 2,
  counter: 1,
}

function ensureDir() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true })
}

function readLedger() {
  ensureDataFile('billing.json', { entries: [] })
  if (!fs.existsSync(billingFile)) {
    fs.writeFileSync(billingFile, JSON.stringify({ entries: [] }, null, 2), 'utf8')
    return { entries: [] }
  }
  try {
    const raw = JSON.parse(fs.readFileSync(billingFile, 'utf8'))
    const entries = Array.isArray(raw?.entries) ? raw.entries : Array.isArray(raw) ? raw : []
    return { entries }
  } catch {
    return { entries: [] }
  }
}

function writeLedger(state) {
  ensureDir()
  fs.writeFileSync(billingFile, JSON.stringify(state, null, 2), 'utf8')
}

function workspaceLabel(workspaceId) {
  const state = listWorkspaces()
  const ws = state.workspaces.find((w) => w.id === workspaceId)
  return ws?.name || workspaceId || 'default'
}

export function quoteGenerateCredits({ prompt = '', templateId = 'counter' } = {}) {
  const weight = TEMPLATE_WEIGHT[templateId] ?? 2
  const lengthFee = Math.min(4, Math.floor(String(prompt).trim().length / 40))
  return Math.max(6, Math.min(16, 6 + weight + lengthFee))
}

export function quoteIterateCredits({ instruction = '' } = {}) {
  const lengthFee = Math.min(3, Math.floor(String(instruction).trim().length / 24))
  return Math.max(2, Math.min(6, 2 + lengthFee))
}

export function clearBillingLedger() {
  if (process.env.STEVEN_ATOMS_STORAGE === 'online') {
    throw new Error('local_store_unavailable')
  }
  writeLedger({ entries: [] })
}

export function listBillingEntries({ workspaceId } = {}) {
  const { entries } = readLedger()
  const sorted = [...entries].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
  if (!workspaceId) return sorted
  return sorted.filter((e) => (e.workspace_id || 'default') === workspaceId)
}

function appendEntry(entry) {
  const state = readLedger()
  state.entries.unshift(entry)
  // Keep the mock ledger bounded for local demos.
  state.entries = state.entries.slice(0, 300)
  writeLedger(state)
  return entry
}

export function recordProjectCharge({
  action,
  credits,
  project,
  note,
}) {
  const amount = Math.max(0, Number(credits) || 0)
  const workspaceId = project.workspace_id || 'default'
  const nextUsed = Math.max(0, Number(project.credits_used) || 0) + amount
  const updated = {
    ...project,
    credits_used: nextUsed,
    updated_at: new Date().toISOString(),
  }
  saveProject(updated)

  const entry = appendEntry({
    id: createId(),
    action, // generate | iterate
    credits: amount,
    direction: 'debit',
    project_id: project.id,
    project_title: project.title,
    workspace_id: workspaceId,
    workspace_name: workspaceLabel(workspaceId),
    note: note || '',
    created_at: new Date().toISOString(),
  })

  return { project: updated, entry, credits: amount }
}

export function recordTopUp({ amount, note } = {}) {
  const credits = Math.max(0, Number(amount) || 0)
  const entry = appendEntry({
    id: createId(),
    action: 'topup',
    credits,
    direction: 'credit',
    project_id: null,
    project_title: null,
    workspace_id: null,
    workspace_name: null,
    note: note || 'Mock top-up',
    created_at: new Date().toISOString(),
  })
  return { entry, credits }
}

export function chargeIterate(projectId, { instruction = '' } = {}) {
  const project = getProject(projectId)
  if (!project) return null
  const credits = quoteIterateCredits({ instruction })
  return recordProjectCharge({
    action: 'iterate',
    credits,
    project,
    note: String(instruction || '').trim().slice(0, 80),
  })
}
