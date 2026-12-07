/** Workspace ids shared with server store (`data/workspaces.json`). */
export const DEFAULT_WORKSPACE_ID = 'default'

export type WorkspaceRecord = {
  id: string
  name: string
  created_at: string
}
