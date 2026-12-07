import {
  listProjects,
  getProject,
  saveProject,
  deleteProject,
  createId,
  listWorkspaces,
  createWorkspace,
  setActiveWorkspace,
  deleteWorkspace,
  resetLocalBoard,
} from './store.mjs'
import { pickTemplate } from './generate.mjs'
import {
  materializeBuild,
  buildingPlaceholderHtml,
  initialBuildingStages,
} from './build-jobs.mjs'
import { resolveStorage } from './runtime.mjs'
import {
  listBillingEntries,
  clearBillingLedger,
  quoteGenerateCredits,
  recordProjectCharge,
  recordTopUp,
  chargeIterate,
} from './billing.mjs'

async function readBody(req) {
  const chunks = []
  for await (const c of req) chunks.push(c)
  if (!chunks.length) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return {}
  }
}

function send(res, status, data) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(data))
}

function presentProject(project) {
  const { project: view, persist } = materializeBuild(project)
  if (persist && view?.id) saveProject(view)
  return view
}

export function localApiPlugin() {
  return {
    name: 'steven-atoms-local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url || '').split('?')[0]
        if (!url.startsWith('/api/')) return next()
        process.env.STEVEN_ATOMS_STORAGE = 'local'

        try {
          if (url === '/api/health' && req.method === 'GET') {
            return send(res, 200, {
              ok: true,
              mode: process.env.GENERATION_MODE || 'mock',
              service: 'steven-atoms-demo',
              title: 'Steven Atoms Demo',
              runtime: 'vite-middleware',
              storage: resolveStorage('local'),
            })
          }

          if (url === '/api/workspaces' && req.method === 'GET') {
            return send(res, 200, listWorkspaces())
          }

          if (url === '/api/workspaces' && req.method === 'POST') {
            const body = await readBody(req)
            const created = createWorkspace(body.name)
            if (!created) {
              const empty = !String(body.name || '').trim()
              return send(res, 400, { error: empty ? 'name_required' : 'duplicate_name' })
            }
            return send(res, 201, created)
          }

          if (url === '/api/workspaces/active' && req.method === 'PUT') {
            const body = await readBody(req)
            const state = setActiveWorkspace(String(body.id || ''))
            if (!state) return send(res, 404, { error: 'workspace_not_found' })
            return send(res, 200, state)
          }

          const wsDetail = url.match(/^\/api\/workspaces\/([^/?#]+)$/)
          if (wsDetail && req.method === 'DELETE') {
            const id = decodeURIComponent(wsDetail[1])
            if (id === 'active') return send(res, 404, { error: 'not_found' })
            const state = deleteWorkspace(id)
            if (!state) return send(res, 400, { error: 'cannot_delete_workspace' })
            return send(res, 200, state)
          }

          if (url === '/api/projects' && req.method === 'GET') {
            const full = req.url || ''
            const q = new URL(full, 'http://local').searchParams
            const workspaceId = q.get('workspaceId')
            let projects = listProjects().map(presentProject)
            if (workspaceId) {
              projects = projects.filter((p) => (p.workspace_id || 'default') === workspaceId)
            }
            return send(res, 200, { projects })
          }

          const detail = url.match(/^\/api\/projects\/([^/?#]+)/)
          if (detail && req.method === 'GET') {
            const project = getProject(decodeURIComponent(detail[1]))
            if (!project) return send(res, 404, { error: 'not_found' })
            return send(res, 200, { project: presentProject(project) })
          }

          if (detail && req.method === 'PATCH') {
            const id = decodeURIComponent(detail[1])
            const existing = getProject(id)
            if (!existing) return send(res, 404, { error: 'not_found' })
            const body = await readBody(req)
            let project = {
              ...existing,
              html: typeof body.html === 'string' ? body.html : existing.html,
              prompt: typeof body.prompt === 'string' ? body.prompt : existing.prompt,
              workspace_id:
                typeof body.workspaceId === 'string' ? body.workspaceId : existing.workspace_id,
              updated_at: new Date().toISOString(),
            }
            saveProject(project)

            let charge = null
            if (body.charge === 'iterate') {
              charge = chargeIterate(id, { instruction: body.instruction || body.prompt || '' })
              if (charge) project = charge.project
            }

            return send(res, 200, {
              project,
              charge: charge
                ? { credits: charge.credits, entry: charge.entry, action: 'iterate' }
                : null,
            })
          }

          if (detail && req.method === 'DELETE') {
            const id = decodeURIComponent(detail[1])
            const ok = deleteProject(id)
            if (!ok) return send(res, 404, { error: 'not_found' })
            return send(res, 200, { ok: true, id })
          }

          if (url === '/api/generate' && req.method === 'POST') {
            const body = await readBody(req)
            const prompt = String(body.prompt || '').trim()
            if (!prompt) return send(res, 400, { error: 'prompt_required' })

            const picked = pickTemplate(prompt, body.exampleId)
            const stages = initialBuildingStages(prompt)
            const now = new Date().toISOString()
            const billed = quoteGenerateCredits({
              prompt,
              templateId: picked.template_id,
            })
            let project = {
              id: createId(),
              title: picked.title,
              prompt,
              html: buildingPlaceholderHtml(),
              mode: 'mock',
              template_id: picked.template_id,
              workspace_id: typeof body.workspaceId === 'string' && body.workspaceId
                ? body.workspaceId
                : 'default',
              status: 'building',
              progress: 8,
              credits_used: 0,
              result_html: picked.html,
              stages,
              created_at: now,
              updated_at: now,
            }
            saveProject(project)
            const charge = recordProjectCharge({
              action: 'generate',
              credits: billed,
              project,
              note: prompt.slice(0, 80),
            })
            project = presentProject(charge.project)
            return send(res, 200, {
              project,
              stages: project.stages || stages,
              charge: { credits: charge.credits, entry: charge.entry, action: 'generate' },
            })
          }

          if (url === '/api/billing' && req.method === 'GET') {
            const full = req.url || ''
            const q = new URL(full, 'http://local').searchParams
            const workspaceId = q.get('workspaceId') || undefined
            const entries = listBillingEntries({ workspaceId: workspaceId || undefined })
            return send(res, 200, {
              entries,
              tariff: {
                generate: '6 + template_weight + prompt_fee (cap 16)',
                iterate: '2 + instruction_fee (cap 6)',
              },
            })
          }

          if (url === '/api/billing/topup' && req.method === 'POST') {
            const body = await readBody(req)
            const amount = Number(body.amount) || 0
            if (amount <= 0) return send(res, 400, { error: 'amount_required' })
            const result = recordTopUp({ amount, note: body.note || 'Mock top-up' })
            return send(res, 200, result)
          }

          if (url === '/api/reset' && req.method === 'POST') {
            const storage = resolveStorage('local')
            const state = resetLocalBoard()
            clearBillingLedger()
            return send(res, 200, { ok: true, storage, ...state, projects: [] })
          }

          return send(res, 404, { error: 'unknown_route' })
        } catch (err) {
          console.error('[local-api]', err)
          return send(res, 500, { error: 'server_error', message: String(err?.message || err) })
        }
      })
    },
  }
}
