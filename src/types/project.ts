export type StageStatus = 'pending' | 'active' | 'done' | 'error'

export type AgentStage = {
  id: string
  role: string
  message: string
  status: StageStatus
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
  stages?: AgentStage[]
  created_at: string
  updated_at: string
}

export type HealthResponse = {
  ok: boolean
  mode: string
  service?: string
  title?: string
  runtime?: string
}
