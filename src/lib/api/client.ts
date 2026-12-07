import type { AgentStage, HealthResponse, Project } from '../../types/project'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  })
  const data = await res.json()
  if (!res.ok) {
    throw new Error(data?.error || res.statusText)
  }
  return data as T
}

export const apiClient = {
  health: () => request<HealthResponse>('/api/health'),
  listProjects: () => request<{ projects: Project[] }>('/api/projects'),
  getProject: (id: string) => request<{ project: Project }>(`/api/projects/${id}`),
  generate: (prompt: string, exampleId?: string) =>
    request<{ project: Project; stages: AgentStage[] }>('/api/generate', {
      method: 'POST',
      body: JSON.stringify({ prompt, exampleId }),
    }),
}
