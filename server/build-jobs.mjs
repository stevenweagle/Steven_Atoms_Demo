import { buildStages } from './generate.mjs'
import { pickTemplate } from './generate.mjs'

/** Each stage stays active for this long. After Publisher, the next read marks every stage done. */
const STEP_MS = 1000

const PLACEHOLDER_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Building…</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      font-family: system-ui, sans-serif;
      background: #0f121a;
      color: #d7deff;
    }
    .box {
      text-align: center;
      padding: 24px;
      border: 1px solid rgba(66,103,255,.35);
      border-radius: 16px;
      background: rgba(66,103,255,.08);
    }
    .spin {
      width: 28px;
      height: 28px;
      margin: 0 auto 12px;
      border-radius: 50%;
      border: 3px solid rgba(255,255,255,.15);
      border-top-color: #4267ff;
      animation: spin 0.9s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div class="box">
    <div class="spin" aria-hidden="true"></div>
    <div>Agents are building this app…</div>
  </div>
</body>
</html>`

const PROGRESS_AT = [12, 32, 55, 74, 90]

function stagesFor(prompt, activeIndex, done) {
  return buildStages(prompt).map((s, idx) => {
    if (done || idx < activeIndex) return { ...s, status: 'done' }
    if (idx === activeIndex) return { ...s, status: 'active' }
    return { ...s, status: 'pending' }
  })
}

function resolveFinalHtml(project) {
  if (typeof project.result_html === 'string' && project.result_html && !project.result_html.includes('Agents are building')) {
    return project.result_html
  }
  if (typeof project.html === 'string' && project.html && !project.html.includes('Agents are building')) {
    return project.html
  }
  try {
    return pickTemplate(project.prompt || '', project.template_id).html
  } catch {
    return project.html || PLACEHOLDER_HTML
  }
}

/**
 * Mock progress is derived from created_at, so a 1s poll always moves forward
 * and a dev-server reload cannot freeze the pipeline on Reviewer.
 * Returns { project, persist } — persist only when a build just finished.
 */
export function materializeBuild(project, now = Date.now()) {
  if (!project || project.status !== 'building') {
    if (project?.status === 'ready' && Array.isArray(project.stages)) {
      const stages = project.stages.map((s) => ({ ...s, status: 'done' }))
      const view = { ...project, stages, progress: 100 }
      delete view.result_html
      return { project: view, persist: false }
    }
    return { project, persist: false }
  }

  const started = Date.parse(project.created_at || '') || now
  const elapsed = Math.max(0, now - started)
  const done = elapsed >= STEP_MS * 5
  const activeIndex = Math.min(4, Math.floor(elapsed / STEP_MS))
  const stages = stagesFor(project.prompt || '', activeIndex, done)

  if (!done) {
    const view = {
      ...project,
      status: 'building',
      progress: PROGRESS_AT[activeIndex] ?? 12,
      stages,
      html: project.html && !String(project.html).includes('Agents are building')
        ? PLACEHOLDER_HTML
        : project.html || PLACEHOLDER_HTML,
    }
    delete view.result_html
    return { project: view, persist: false }
  }

  const html = resolveFinalHtml(project)
  const finished = {
    ...project,
    status: 'ready',
    progress: 100,
    stages,
    html,
    updated_at: new Date(now).toISOString(),
  }
  delete finished.result_html
  return { project: finished, persist: true }
}

export function buildingPlaceholderHtml() {
  return PLACEHOLDER_HTML
}

export function initialBuildingStages(prompt) {
  return stagesFor(prompt, 0, false)
}
