import type { Project, Stage } from './api'

/** Keep in sync with server/build-jobs.mjs STEP_MS / PROGRESS_AT. */
const STEP_MS = 1000
const PROGRESS_AT = [12, 32, 55, 74, 90]

/**
 * Derive mock pipeline progress from created_at on the client.
 * Online Blobs is eventually consistent; relying only on /api/projects polls
 * can leave the UI stuck on Planner even while the server clock has moved on.
 * Keep status=building until the server returns ready (so html can arrive).
 */
export function clientBuildView(project: Project, now = Date.now()): Project {
  if (!project || (project.status || 'ready') !== 'building') return project

  const started = Date.parse(project.created_at || '') || now
  const elapsed = Math.max(0, now - started)
  const finishedClock = elapsed >= STEP_MS * 5
  const activeIndex = Math.min(4, Math.floor(elapsed / STEP_MS))
  const base =
    Array.isArray(project.stages) && project.stages.length > 0
      ? project.stages
      : ([
          { id: 'planner', role: 'Planner', message: '…', status: 'pending' },
          { id: 'product', role: 'Product', message: '…', status: 'pending' },
          { id: 'engineer', role: 'Engineer', message: '…', status: 'pending' },
          { id: 'reviewer', role: 'Reviewer', message: '…', status: 'pending' },
          { id: 'publisher', role: 'Publisher', message: '…', status: 'pending' },
        ] satisfies Stage[])

  const stages = base.map((s, idx) => {
    if (finishedClock || idx < activeIndex) return { ...s, status: 'done' as const }
    if (idx === activeIndex) return { ...s, status: 'active' as const }
    return { ...s, status: 'pending' as const }
  })

  const hasAppHtml =
    typeof project.html === 'string' &&
    project.html.length > 0 &&
    !project.html.includes('Agents are building')

  // When the mock clock is done and preview already has real HTML, mark ready
  // so iterate / chat are not blocked waiting on a lagging Blobs read.
  if (finishedClock && hasAppHtml) {
    return {
      ...project,
      status: 'ready',
      progress: 100,
      stages: stages.map((s) => ({ ...s, status: 'done' as const })),
    }
  }

  return {
    ...project,
    status: 'building',
    progress: finishedClock ? 99 : (PROGRESS_AT[activeIndex] ?? 12),
    stages,
  }
}
