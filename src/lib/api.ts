export type Stage = {
  id: string
  role: string
  message: string
  status: 'pending' | 'active' | 'done' | 'error'
}

export type ProjectStatus = 'building' | 'ready' | 'failed'

export type Project = {
  id: string
  title: string
  prompt: string
  html: string
  mode: string
  template_id?: string
  workspace_id?: string
  status?: ProjectStatus
  progress?: number
  credits_used?: number
  stages?: Stage[]
  created_at: string
  updated_at: string
}

export type Workspace = {
  id: string
  name: string
  created_at: string
}

export type BillingEntry = {
  id: string
  action: 'generate' | 'iterate' | 'topup' | string
  credits: number
  direction: 'debit' | 'credit' | string
  project_id?: string | null
  project_title?: string | null
  workspace_id?: string | null
  workspace_name?: string | null
  note?: string
  created_at: string
}

export type ChargeInfo = {
  credits: number
  action: string
  entry?: BillingEntry
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data?.error || res.statusText)
  return data as T
}

export const api = {
  health: () =>
    req<{ ok: boolean; mode: string; storage?: 'local' | 'online'; runtime?: string }>('/api/health'),
  listProjects: (workspaceId?: string) =>
    req<{ projects: Project[] }>(
      workspaceId ? `/api/projects?workspaceId=${encodeURIComponent(workspaceId)}` : '/api/projects',
    ),
  getProject: (id: string) => req<{ project: Project }>(`/api/projects/${id}`),
  listWorkspaces: () =>
    req<{ workspaces: Workspace[]; active_id: string }>('/api/workspaces'),
  createWorkspace: (name: string) =>
    req<{ workspaces: Workspace[]; active_id: string; workspace: Workspace }>('/api/workspaces', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  setActiveWorkspace: (id: string) =>
    req<{ workspaces: Workspace[]; active_id: string }>('/api/workspaces/active', {
      method: 'PUT',
      body: JSON.stringify({ id }),
    }),
  deleteWorkspace: (id: string) =>
    req<{ workspaces: Workspace[]; active_id: string; removed: number }>(
      `/api/workspaces/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
  generate: (prompt: string, exampleId?: string, workspaceId?: string) =>
    req<{ project: Project; stages: Stage[]; charge?: ChargeInfo }>('/api/generate', {
      method: 'POST',
      body: JSON.stringify({ prompt, exampleId, workspaceId }),
    }),
  updateProject: (
    id: string,
    patch: {
      html?: string
      prompt?: string
      workspaceId?: string
      charge?: 'iterate'
      instruction?: string
    },
  ) =>
    req<{ project: Project; charge?: ChargeInfo | null }>(`/api/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteProject: (id: string) =>
    req<{ ok: boolean; id: string }>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  listBilling: (workspaceId?: string) =>
    req<{ entries: BillingEntry[]; tariff?: Record<string, string> }>(
      workspaceId
        ? `/api/billing?workspaceId=${encodeURIComponent(workspaceId)}`
        : '/api/billing',
    ),
  topUp: (amount: number, note?: string) =>
    req<{ entry: BillingEntry; credits: number }>('/api/billing/topup', {
      method: 'POST',
      body: JSON.stringify({ amount, note }),
    }),
  resetData: () =>
    req<{
      ok: boolean
      storage: 'local' | 'online'
      workspaces: Workspace[]
      active_id: string
      projects: Project[]
    }>('/api/reset', { method: 'POST' }),
}
