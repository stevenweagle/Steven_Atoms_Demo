import { getStore } from '@netlify/blobs'
import { createId, DEFAULT_WORKSPACE } from './store.mjs'
import { assertStorage, resolveStorage } from './runtime.mjs'
import { pickTemplate } from './generate.mjs'
import {
  materializeBuild,
  buildingPlaceholderHtml,
  initialBuildingStages,
} from './build-jobs.mjs'
import { quoteGenerateCredits, quoteIterateCredits } from './billing.mjs'

function store() {
  assertStorage('online')
  // Default store mode. Avoid strong-consistency options: they need extra
  // edge URLs that are not always present in the function runtime context.
  return getStore('steven-atoms')
}

async function readJson(key, fallback) {
  const value = await store().get(key, { type: 'json' })
  return value == null ? structuredClone(fallback) : value
}

async function writeJson(key, value) {
  await store().setJSON(key, value)
}

export async function resetBlobBoard() {
  const state = {
    workspaces: [{ ...DEFAULT_WORKSPACE }],
    active_id: DEFAULT_WORKSPACE.id,
  }
  await writeJson('projects', [])
  await writeJson('workspaces', state)
  await writeJson('billing', { entries: [] })
  return { ok: true, storage: 'online', ...state, projects: [] }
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
    workspace_id:
      typeof project.workspace_id === 'string' && project.workspace_id
        ? project.workspace_id
        : DEFAULT_WORKSPACE.id,
    status,
    progress,
    credits_used: Number.isFinite(creditsRaw) && creditsRaw > 0 ? Math.round(creditsRaw) : 0,
  }
}

async function listWorkspaces() {
  const raw = await readJson('workspaces', {
    workspaces: [DEFAULT_WORKSPACE],
    active_id: 'default',
  })
  const list = Array.isArray(raw?.workspaces) ? raw.workspaces : []
  const normalized = list
    .filter((w) => w && typeof w.id === 'string' && typeof w.name === 'string')
    .map((w) => ({
      id: w.id,
      name: String(w.name).slice(0, 48),
      created_at: w.created_at || new Date().toISOString(),
    }))
  if (!normalized.some((w) => w.id === DEFAULT_WORKSPACE.id)) {
    normalized.unshift({ ...DEFAULT_WORKSPACE })
  }
  const active =
    typeof raw?.active_id === 'string' && normalized.some((w) => w.id === raw.active_id)
      ? raw.active_id
      : normalized[0].id
  const state = { workspaces: normalized, active_id: active }
  await writeJson('workspaces', state)
  return state
}

async function listProjects() {
  const items = await readJson('projects', [])
  const list = Array.isArray(items) ? items.map(normalizeProject) : []
  return list.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
}

async function saveProjects(items) {
  await writeJson('projects', items)
}

async function saveProject(project) {
  const items = await listProjects()
  const next = normalizeProject(project)
  const idx = items.findIndex((p) => p.id === next.id)
  if (idx >= 0) items[idx] = next
  else items.unshift(next)
  await saveProjects(items)
  return next
}

function workspaceLabel(state, workspaceId) {
  return state.workspaces.find((w) => w.id === workspaceId)?.name || workspaceId || 'default'
}

async function listBilling() {
  const raw = await readJson('billing', { entries: [] })
  const entries = Array.isArray(raw?.entries) ? raw.entries : []
  return entries.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
}

async function appendEntry(entry) {
  const entries = await listBilling()
  entries.unshift(entry)
  await writeJson('billing', { entries: entries.slice(0, 300) })
  return entry
}

async function recordProjectCharge({ action, credits, project, note }) {
  const amount = Math.max(0, Number(credits) || 0)
  const workspaceId = project.workspace_id || 'default'
  const updated = {
    ...project,
    credits_used: Math.max(0, Number(project.credits_used) || 0) + amount,
    updated_at: new Date().toISOString(),
  }
  await saveProject(updated)
  const state = await listWorkspaces()
  const entry = await appendEntry({
    id: createId(),
    action,
    credits: amount,
    direction: 'debit',
    project_id: project.id,
    project_title: project.title,
    workspace_id: workspaceId,
    workspace_name: workspaceLabel(state, workspaceId),
    note: note || '',
    created_at: new Date().toISOString(),
  })
  return { project: updated, entry, credits: amount }
}

async function presentProject(project) {
  const { project: view, persist } = materializeBuild(project)
  if (persist && view?.id) await saveProject(view)
  return view
}

export async function handleApi({ method, pathname, query, body }) {
  const url = pathname.split('?')[0]

  if (url === '/api/health' && method === 'GET') {
    return {
      status: 200,
      data: {
        ok: true,
        mode: process.env.GENERATION_MODE || 'mock',
        service: 'steven-atoms-demo',
        title: 'Steven Atoms Demo',
        runtime: 'netlify-blobs',
        storage: resolveStorage('online'),
      },
    }
  }

  if (url === '/api/workspaces' && method === 'GET') {
    return { status: 200, data: await listWorkspaces() }
  }

  if (url === '/api/workspaces' && method === 'POST') {
    const trimmed = String(body.name || '')
      .trim()
      .replace(/\s*的工作区$/u, '')
      .replace(/\s*workspace$/i, '')
      .trim()
      .slice(0, 40)
    if (!trimmed) return { status: 400, data: { error: 'name_required' } }
    const state = await listWorkspaces()
    if (state.workspaces.some((w) => w.name.toLowerCase() === trimmed.toLowerCase())) {
      return { status: 400, data: { error: 'duplicate_name' } }
    }
    const workspace = { id: createId(), name: trimmed, created_at: new Date().toISOString() }
    state.workspaces.push(workspace)
    state.active_id = workspace.id
    await writeJson('workspaces', state)
    return { status: 201, data: { ...state, workspace } }
  }

  if (url === '/api/workspaces/active' && method === 'PUT') {
    const state = await listWorkspaces()
    const id = String(body.id || '')
    if (!state.workspaces.some((w) => w.id === id)) {
      return { status: 404, data: { error: 'workspace_not_found' } }
    }
    state.active_id = id
    await writeJson('workspaces', state)
    return { status: 200, data: state }
  }

  const wsDetail = url.match(/^\/api\/workspaces\/([^/?#]+)$/)
  if (wsDetail && method === 'DELETE') {
    const id = decodeURIComponent(wsDetail[1])
    if (!id || id === 'default' || id === 'active') {
      return { status: 400, data: { error: 'cannot_delete_workspace' } }
    }
    const state = await listWorkspaces()
    if (!state.workspaces.some((w) => w.id === id)) {
      return { status: 400, data: { error: 'cannot_delete_workspace' } }
    }
    const projects = await listProjects()
    const kept = []
    let removed = 0
    for (const p of projects) {
      if ((p.workspace_id || 'default') === id) {
        removed += 1
        continue
      }
      kept.push(p)
    }
    if (removed > 0) await saveProjects(kept)
    const next = {
      workspaces: state.workspaces.filter((w) => w.id !== id),
      active_id: state.active_id === id ? 'default' : state.active_id,
    }
    await writeJson('workspaces', next)
    return { status: 200, data: { ...next, removed } }
  }

  if (url === '/api/projects' && method === 'GET') {
    let projects = await Promise.all((await listProjects()).map(presentProject))
    const workspaceId = query.get('workspaceId')
    if (workspaceId) {
      projects = projects.filter((p) => (p.workspace_id || 'default') === workspaceId)
    }
    return { status: 200, data: { projects } }
  }

  const detail = url.match(/^\/api\/projects\/([^/?#]+)/)
  if (detail && method === 'GET') {
    const id = decodeURIComponent(detail[1])
    const project = (await listProjects()).find((p) => p.id === id)
    if (!project) return { status: 404, data: { error: 'not_found' } }
    return { status: 200, data: { project: await presentProject(project) } }
  }

  if (detail && method === 'PATCH') {
    const id = decodeURIComponent(detail[1])
    const existing = (await listProjects()).find((p) => p.id === id)
    if (!existing) return { status: 404, data: { error: 'not_found' } }
    const html = typeof body.html === 'string' ? body.html : existing.html
    let project = await saveProject({
      ...existing,
      html,
      prompt: typeof body.prompt === 'string' ? body.prompt : existing.prompt,
      workspace_id: typeof body.workspaceId === 'string' ? body.workspaceId : existing.workspace_id,
      template_id:
        typeof body.templateId === 'string' && body.templateId
          ? body.templateId
          : existing.template_id,
      // Iterate always lands on a finished preview.
      status: body.charge === 'iterate' ? 'ready' : existing.status,
      progress: body.charge === 'iterate' ? 100 : existing.progress,
      updated_at: new Date().toISOString(),
    })
    let charge = null
    if (body.charge === 'iterate') {
      const credits = quoteIterateCredits({ instruction: body.instruction || body.prompt || '' })
      const result = await recordProjectCharge({
        action: 'iterate',
        credits,
        project,
        note: String(body.instruction || '').trim().slice(0, 80),
      })
      // Prefer the HTML the client just sent; avoid eventual-consistency stale reads.
      project = { ...result.project, html, status: 'ready', progress: 100 }
      charge = { credits: result.credits, entry: result.entry, action: 'iterate' }
    }
    return { status: 200, data: { project, charge } }
  }

  if (detail && method === 'DELETE') {
    const id = decodeURIComponent(detail[1])
    const items = await listProjects()
    const next = items.filter((p) => p.id !== id)
    if (next.length === items.length) return { status: 404, data: { error: 'not_found' } }
    await saveProjects(next)
    return { status: 200, data: { ok: true, id } }
  }

  if (url === '/api/generate' && method === 'POST') {
    const prompt = String(body.prompt || '').trim()
    if (!prompt) return { status: 400, data: { error: 'prompt_required' } }
    const picked = pickTemplate(prompt, body.exampleId)
    const stages = initialBuildingStages(prompt)
    const now = new Date().toISOString()
    const billed = quoteGenerateCredits({ prompt, templateId: picked.template_id })
    let project = {
      id: createId(),
      title: picked.title,
      prompt,
      html: buildingPlaceholderHtml(),
      mode: 'mock',
      template_id: picked.template_id,
      workspace_id:
        typeof body.workspaceId === 'string' && body.workspaceId ? body.workspaceId : 'default',
      status: 'building',
      progress: 8,
      credits_used: 0,
      result_html: picked.html,
      stages,
      created_at: now,
      updated_at: now,
    }
    await saveProject(project)
    const charge = await recordProjectCharge({
      action: 'generate',
      credits: billed,
      project,
      note: prompt.slice(0, 80),
    })
    project = await presentProject(charge.project)
    return {
      status: 200,
      data: {
        project,
        stages: project.stages || stages,
        charge: { credits: charge.credits, entry: charge.entry, action: 'generate' },
      },
    }
  }

  if (url === '/api/billing' && method === 'GET') {
    const workspaceId = query.get('workspaceId') || ''
    let entries = await listBilling()
    if (workspaceId) entries = entries.filter((e) => (e.workspace_id || 'default') === workspaceId)
    return {
      status: 200,
      data: {
        entries,
        tariff: {
          generate: '6 + template_weight + prompt_fee (cap 16)',
          iterate: '2 + instruction_fee (cap 6)',
        },
      },
    }
  }

  if (url === '/api/reset' && method === 'POST') {
    return { status: 200, data: await resetBlobBoard() }
  }

  if (url === '/api/billing/topup' && method === 'POST') {
    const amount = Number(body.amount) || 0
    if (amount <= 0) return { status: 400, data: { error: 'amount_required' } }
    const entry = await appendEntry({
      id: createId(),
      action: 'topup',
      credits: amount,
      direction: 'credit',
      project_id: null,
      project_title: null,
      workspace_id: null,
      workspace_name: null,
      note: body.note || 'Mock top-up',
      created_at: new Date().toISOString(),
    })
    return { status: 200, data: { entry, credits: amount } }
  }

  return { status: 404, data: { error: 'unknown_route', path: url } }
}
