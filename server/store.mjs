import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

// Local board only. Online path uses Blobs and never reads these files.
// Resolve from process.cwd() so the Netlify bundle does not need module URLs.
const dataDir = path.resolve(process.cwd(), 'data')
const defaultsDir = path.join(dataDir, 'defaults')
const projectsFile = path.join(dataDir, 'projects.json')
const workspacesFile = path.join(dataDir, 'workspaces.json')

const DEFAULT_WORKSPACE = {
  id: 'default',
  name: 'Steven Workspace',
  created_at: '2026-01-01T00:00:00.000Z',
}

function ensureDir() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true })
}

/** Copy the committed seed into data/ only when the live file is missing. Never overwrites an existing local board. */
export function ensureDataFile(filename, fallback) {
  ensureDir()
  const file = path.join(dataDir, filename)
  if (fs.existsSync(file)) return file
  const seed = path.join(defaultsDir, filename)
  if (fs.existsSync(seed)) fs.copyFileSync(seed, file)
  else fs.writeFileSync(file, JSON.stringify(fallback, null, 2), 'utf8')
  return file
}

function readJson(file, fallback) {
  ensureDataFile(path.basename(file), fallback)
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, JSON.stringify(fallback, null, 2), 'utf8')
    return structuredClone(fallback)
  }
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return structuredClone(fallback)
  }
}

function writeJson(file, value) {
  ensureDir()
  fs.writeFileSync(file, JSON.stringify(value, null, 2), 'utf8')
}

function ensureWorkspacesShape(raw) {
  const list = Array.isArray(raw?.workspaces) ? raw.workspaces : Array.isArray(raw) ? raw : []
  const normalized = list
    .filter((w) => w && typeof w.id === 'string' && typeof w.name === 'string')
    .map((w) => ({
      id: w.id,
      name: String(w.name).slice(0, 48),
      created_at: w.created_at || w.createdAt || new Date().toISOString(),
    }))
  if (!normalized.some((w) => w.id === DEFAULT_WORKSPACE.id)) {
    normalized.unshift({ ...DEFAULT_WORKSPACE })
  }
  const active =
    typeof raw?.active_id === 'string' && normalized.some((w) => w.id === raw.active_id)
      ? raw.active_id
      : normalized[0].id
  return { workspaces: normalized, active_id: active }
}

export function listWorkspaces() {
  const state = ensureWorkspacesShape(readJson(workspacesFile, { workspaces: [DEFAULT_WORKSPACE], active_id: 'default' }))
  writeJson(workspacesFile, state)
  return state
}

export function saveWorkspacesState(next) {
  const state = ensureWorkspacesShape(next)
  writeJson(workspacesFile, state)
  return state
}

export function createWorkspace(name) {
  // Store language-neutral base name; UI localizes suffix on display.
  const trimmed = String(name || '')
    .trim()
    .replace(/\s*的工作区$/u, '')
    .replace(/\s*workspace$/i, '')
    .trim()
    .slice(0, 40)
  if (!trimmed) return null
  const state = listWorkspaces()
  if (state.workspaces.some((w) => w.name.toLowerCase() === trimmed.toLowerCase())) {
    return null
  }
  const workspace = {
    id: createId(),
    name: trimmed,
    created_at: new Date().toISOString(),
  }
  state.workspaces.push(workspace)
  state.active_id = workspace.id
  return { ...saveWorkspacesState(state), workspace }
}

export function setActiveWorkspace(id) {
  const state = listWorkspaces()
  if (!state.workspaces.some((w) => w.id === id)) return null
  state.active_id = id
  return saveWorkspacesState(state)
}

export function deleteWorkspace(id) {
  if (!id || id === DEFAULT_WORKSPACE.id) return null
  const state = listWorkspaces()
  if (!state.workspaces.some((w) => w.id === id)) return null

  const nextWorkspaces = state.workspaces.filter((w) => w.id !== id)
  const nextActive =
    state.active_id === id ? DEFAULT_WORKSPACE.id : state.active_id

  const projects = listProjects()
  const kept = []
  let removed = 0
  for (const p of projects) {
    if ((p.workspace_id || DEFAULT_WORKSPACE.id) === id) {
      removed += 1
      continue
    }
    kept.push(p)
  }
  if (removed > 0) writeJson(projectsFile, kept)

  const saved = saveWorkspacesState({
    workspaces: nextWorkspaces,
    active_id: nextActive,
  })
  return { ...saved, removed }
}

function normalizeProject(project) {
  if (!project || typeof project !== 'object') return project
  const status =
    project.status === 'building' || project.status === 'failed' || project.status === 'ready'
      ? project.status
      : 'ready'
  const progressRaw = Number(project.progress)
  const progress =
    status === 'building'
      ? Math.max(0, Math.min(100, Number.isFinite(progressRaw) ? progressRaw : 0))
      : status === 'ready'
        ? 100
        : Number.isFinite(progressRaw)
          ? Math.max(0, Math.min(100, progressRaw))
          : 0
  const creditsRaw = Number(project.credits_used)
  return {
    ...project,
    workspace_id: typeof project.workspace_id === 'string' && project.workspace_id
      ? project.workspace_id
      : DEFAULT_WORKSPACE.id,
    status,
    progress,
    credits_used: Number.isFinite(creditsRaw) && creditsRaw > 0 ? Math.round(creditsRaw) : 0,
  }
}

export function listProjects() {
  const items = readJson(projectsFile, [])
  if (!Array.isArray(items)) return []
  let dirty = false
  const normalized = items.map((item) => {
    if (item && typeof item === 'object' && !item.workspace_id) dirty = true
    return normalizeProject(item)
  })
  if (dirty) writeJson(projectsFile, normalized)
  return normalized.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
}

export function getProject(id) {
  return listProjects().find((p) => p.id === id) || null
}

export function saveProject(project) {
  const items = listProjects()
  const next = normalizeProject(project)
  const idx = items.findIndex((p) => p.id === next.id)
  if (idx >= 0) items[idx] = next
  else items.unshift(next)
  writeJson(projectsFile, items)
  return next
}

export function deleteProject(id) {
  const items = listProjects()
  const next = items.filter((p) => p.id !== id)
  if (next.length === items.length) return false
  writeJson(projectsFile, next)
  return true
}

/** Mark orphaned building rows as failed after process restart. */
export function healStaleBuildingProjects(maxAgeMs = 5 * 60 * 1000) {
  const items = listProjects()
  const now = Date.now()
  let dirty = false
  const next = items.map((p) => {
    if (p.status !== 'building') return p
    const updated = Date.parse(p.updated_at || p.created_at || '') || 0
    if (now - updated < maxAgeMs) return p
    dirty = true
    return {
      ...p,
      status: 'failed',
      progress: p.progress || 0,
      updated_at: new Date().toISOString(),
    }
  })
  if (dirty) writeJson(projectsFile, next)
  return dirty
}

/** Wipe projects and extra workspaces. Leaves the undeletable default workspace. */
export function resetLocalBoard() {
  if (process.env.STEVEN_ATOMS_STORAGE === 'online') {
    throw new Error('local_store_unavailable')
  }
  writeJson(projectsFile, [])
  const state = {
    workspaces: [{ ...DEFAULT_WORKSPACE }],
    active_id: DEFAULT_WORKSPACE.id,
  }
  writeJson(workspacesFile, state)
  return state
}

export function createId() {
  return randomUUID()
}

export { DEFAULT_WORKSPACE }
