import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Topbar } from '../components/Topbar'
import { TemplateGallery } from '../components/TemplateGallery'
import { api, type BillingEntry, type Project, type Stage, type Workspace } from '../lib/api'
import { applyMockIterate, getIterateChips } from '../lib/mockIterate'
import { findTemplateMeta, getTemplate, getTemplates } from '../lib/templatesCatalog'
import { useI18n } from '../lib/i18n'
import { DEFAULT_WORKSPACE_ID } from '../lib/workspaceStore'
import { clientBuildView } from '../lib/buildProgress'
import { guessTemplateId, quoteGenerateCredits, quoteIterateCredits } from '../lib/creditTariff'
import { LLM_PROVIDERS, matchProvider } from '../lib/llmProviders'
import {
  loadSettings,
  PLAN_CREDIT_GRANT,
  PLAN_META,
  PLAN_RANK,
  saveSettings,
  SKILL_META,
  type AppSettings,
  type LocaleId,
  type PlanId,
  type SkillId,
} from '../lib/settingsStore'

type NavId =
  | 'home'
  | 'studio'
  | 'projects'
  | 'resources'
  | 'skills'
  | 'schedules'
  | 'billing'
  | 'settings'
  | 'profile'

type ChatMsg = { role: 'user' | 'assistant'; text: string }

const STAGE_ROLES = [
  { id: 'planner', role: 'Planner' },
  { id: 'product', role: 'Product' },
  { id: 'engineer', role: 'Engineer' },
  { id: 'reviewer', role: 'Reviewer' },
  { id: 'publisher', role: 'Publisher' },
] as const

function maskKey(key: string, noneLabel: string) {
  if (!key) return noneLabel
  if (key.length < 8) return '••••'
  return `${key.slice(0, 3)}••••${key.slice(-4)}`
}

/** Stable iframe key from HTML body so progress polling does not white-flash remounts. */
function previewDocKey(html: string) {
  let hash = 0
  const step = Math.max(1, (html.length / 48) | 0)
  for (let i = 0; i < html.length; i += step) hash = (hash * 33 + html.charCodeAt(i)) | 0
  return `${html.length}:${hash}`
}

export function Workspace() {
  const { t, locale, setLocale } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const bootstrapped = useRef(false)
  const [boardReady, setBoardReady] = useState(false)
  const [nav, setNav] = useState<NavId>('home')
  const [collapsed, setCollapsed] = useState(false)
  const workspaceOpen = true
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(DEFAULT_WORKSPACE_ID)
  const [creatingWs, setCreatingWs] = useState(false)
  const [wsMenuOpen, setWsMenuOpen] = useState(false)
  const [wsName, setWsName] = useState('')
  const wsPickerRef = useRef<HTMLDivElement | null>(null)
  const activeWorkspaceIdRef = useRef(activeWorkspaceId)
  activeWorkspaceIdRef.current = activeWorkspaceId
  const pendingCreditRef = useRef<Set<string>>(new Set())
  const planBusy = useRef(false)
  const projectsRef = useRef<Project[]>([])
  const settingsRef = useRef<AppSettings>(loadSettings())
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())
  settingsRef.current = settings

  const [prompt, setPrompt] = useState('')
  const [projects, setProjects] = useState<Project[]>([])
  projectsRef.current = projects
  const [activeId, setActiveId] = useState<string | null>(null)
  const [stages, setStages] = useState<Stage[]>(() =>
    STAGE_ROLES.map((s) => ({ ...s, message: '…', status: 'pending' as const })),
  )
  const [busy, setBusy] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [health, setHealth] = useState('checking…')
  const [storage, setStorage] = useState<'local' | 'online' | null>(null)
  const [chat, setChat] = useState<ChatMsg[]>([])
  const [iterateInput, setIterateInput] = useState('')
  const [billingEntries, setBillingEntries] = useState<BillingEntry[]>([])
  const [billingScope, setBillingScope] = useState<'all' | 'active'>('all')
  const [resetting, setResetting] = useState(false)
  const [resetNote, setResetNote] = useState<{ ok: boolean; text: string } | null>(null)

  const templates = useMemo(() => getTemplates(t), [t])

  const idleStages = useMemo(
    () =>
      STAGE_ROLES.map((s) => ({
        ...s,
        message: t('studio.idleWait'),
        status: 'pending' as const,
      })),
    [t],
  )

  const visibleProjects = useMemo(
    () =>
      projects.filter((p) => {
        const owner = p.workspace_id || DEFAULT_WORKSPACE_ID
        return owner === activeWorkspaceId
      }),
    [projects, activeWorkspaceId],
  )

  const buildingProjects = useMemo(
    () => visibleProjects.filter((p) => (p.status || 'ready') === 'building'),
    [visibleProjects],
  )

  const hasBuilding = buildingProjects.length > 0

  const active = useMemo(
    () => projects.find((p) => p.id === activeId) || null,
    [projects, activeId],
  )

  const iterateChips = useMemo(
    () => getIterateChips(active?.template_id, t),
    [active?.template_id, t],
  )

  const previewReady = Boolean(
    active?.html && !String(active.html).includes('Agents are building'),
  )
  // Online Blobs can lag: stages may finish while status is still "building".
  // Allow iterate once the real app HTML is in the preview.
  const activeBuilding = (active?.status || 'ready') === 'building' && !previewReady
  const generateBusy = submitting
  const generateLocked = settings.credits < 6
  const iterateLocked = settings.credits < 2

  const planName = (id: PlanId) => t(`plan.${id}.name`)
  const planPerks = (id: PlanId) =>
    PLAN_META[id].perks.map((_, idx) => t(`plan.${id}.perks${idx}`))

  function persistSettings(next: AppSettings) {
    setSettings(next)
    saveSettings(next)
  }

  function mergeProjectLists(remote: Project[], local: Project[]) {
    const byId = new Map(remote.map((p) => [p.id, p]))
    // Keep in-flight local builds that Blobs has not echoed yet (landing → generate race).
    for (const p of local) {
      if ((p.status || 'ready') !== 'building') continue
      const remoteHit = byId.get(p.id)
      if (!remoteHit) {
        byId.set(p.id, p)
        continue
      }
      if ((remoteHit.status || 'ready') === 'building') {
        const localTs = Date.parse(p.updated_at || p.created_at || '') || 0
        const remoteTs = Date.parse(remoteHit.updated_at || remoteHit.created_at || '') || 0
        if (localTs >= remoteTs) byId.set(p.id, { ...remoteHit, ...p, html: p.html || remoteHit.html })
      }
    }
    return Array.from(byId.values()).sort((a, b) =>
      String(b.created_at).localeCompare(String(a.created_at)),
    )
  }

  async function refresh(workspaceId = activeWorkspaceIdRef.current) {
    const { projects: list } = await api.listProjects()
    let merged: Project[] = list
    setProjects((prev) => {
      merged = mergeProjectLists(list, prev)
      return merged
    })
    const owned = merged.filter((p) => (p.workspace_id || DEFAULT_WORKSPACE_ID) === workspaceId)
    setActiveId((prev) => {
      if (prev && (owned.some((p) => p.id === prev) || merged.some((p) => p.id === prev))) return prev
      return prev
    })
    return merged
  }

  async function refreshWorkspaces() {
    const state = await api.listWorkspaces()
    setWorkspaces(state.workspaces)
    setActiveWorkspaceId(state.active_id || DEFAULT_WORKSPACE_ID)
    return state
  }

  async function refreshBilling(scope: 'all' | 'active' = billingScope) {
    const workspaceId = scope === 'active' ? activeWorkspaceIdRef.current : undefined
    const { entries } = await api.listBilling(workspaceId)
    setBillingEntries(entries)
    return entries
  }


  useEffect(() => {
    setStages((prev) =>
      prev.map((s) =>
        s.status === 'pending' && (s.message === '…' || /等待|Waiting/.test(s.message))
          ? { ...s, message: t('studio.idleWait') }
          : s,
      ),
    )
  }, [t])

  useEffect(() => {
    api.health()
      .then((h) => {
        const where = h.storage === 'online' ? 'online' : 'local'
        setStorage(where)
        setHealth(`ok · ${h.mode} · ${where}`)
      })
      .catch(() => setHealth('offline'))
    ;(async () => {
      try {
        await refreshWorkspaces()
        await refresh()
        await refreshBilling('all')
      } catch {
        setError(t('studio.loadFail'))
      } finally {
        setBoardReady(true)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!wsMenuOpen) return
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const root = wsPickerRef.current
      if (!root) return
      if (event.target instanceof Node && root.contains(event.target)) return
      setWsMenuOpen(false)
      setCreatingWs(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setWsMenuOpen(false)
      setCreatingWs(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [wsMenuOpen])

  useEffect(() => {
    const syncPrefs = () => {
      const next = loadSettings()
      setSettings(next)
      setWsMenuOpen(false)
      setCreatingWs(false)
    }
    window.addEventListener('steven-atoms-settings', syncPrefs)
    return () => window.removeEventListener('steven-atoms-settings', syncPrefs)
  }, [])

  function settleReadyProject(project: Project) {
    if (!pendingCreditRef.current.has(project.id)) return
    pendingCreditRef.current.delete(project.id)
    if (project.status === 'failed') {
      setError(t('side.buildingFail'))
      if (activeId === project.id) {
        setChat([{ role: 'assistant', text: t('side.buildingFail') }])
      }
      return
    }
    if (activeId === project.id || activeWorkspaceIdRef.current === (project.workspace_id || DEFAULT_WORKSPACE_ID)) {
      setChat([{ role: 'assistant', text: t('studio.generated', { title: project.title }) }])
    }
  }


  useEffect(() => {
    if (nav !== 'billing') return
    void refreshBilling(billingScope).catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav, billingScope, activeWorkspaceId])

  // Advance mock stages from created_at locally. Do not wait on Blobs polls alone.
  useEffect(() => {
    if (!hasBuilding) return
    const tick = () => {
      setProjects((prev) => {
        let changed = false
        const next = prev.map((p) => {
          if ((p.status || 'ready') !== 'building') return p
          const view = clientBuildView(p)
          const before = (p.stages || []).map((s) => s.status).join(',')
          const after = (view.stages || []).map((s) => s.status).join(',')
          if (view.progress !== p.progress || before !== after) changed = true
          return view
        })
        return changed ? next : prev
      })
    }
    tick()
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [hasBuilding])

  // Poll server for the ready HTML / final status. Merge so a lagging Blobs read
  // cannot wipe a project that generate() already put into local state.
  useEffect(() => {
    if (!hasBuilding) return

    let cancelled = false
    const poll = async () => {
      try {
        const { projects: list } = await api.listProjects()
        if (cancelled) return
        const prev = projectsRef.current
        for (const next of list) {
          const before = prev.find((p) => p.id === next.id)
          if (
            before &&
            (before.status || 'ready') === 'building' &&
            (next.status || 'ready') !== 'building'
          ) {
            settleReadyProject(next)
          }
        }
        setProjects((local) => {
          const byId = new Map(list.map((p) => [p.id, p]))
          for (const p of local) {
            if ((p.status || 'ready') === 'building' && !byId.has(p.id)) {
              byId.set(p.id, p)
            }
          }
          return Array.from(byId.values()).sort((a, b) =>
            String(b.created_at).localeCompare(String(a.created_at)),
          )
        })
      } catch {
        /* keep last known list; local tick still advances stages */
      }
    }

    void poll()
    const timer = window.setInterval(() => {
      void poll()
    }, 1000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasBuilding, activeWorkspaceId, locale])

  useEffect(() => {
    if (!active?.stages?.length) return
    const ready = (active.status || 'ready') === 'ready'
    setStages(ready ? active.stages.map((s) => ({ ...s, status: 'done' })) : active.stages)
  }, [active?.id, active?.status, active?.progress, active?.updated_at, active?.stages])

  function refuseIfShort(need: number, messageKey: 'studio.noCredits' | 'studio.noCreditsIterate') {
    const have = Math.max(0, Number(settingsRef.current.credits) || 0)
    if (have >= need) return false
    setError(t(messageKey, { need: String(need), have: String(have) }))
    setNav('billing')
    return true
  }

  async function runGenerate(nextPrompt: string, exampleId?: string) {
    const text = nextPrompt.trim()
    if (!text || submitting) return
    const templateId = guessTemplateId(text, exampleId)
    const need = quoteGenerateCredits(text, templateId)
    if (refuseIfShort(need, 'studio.noCredits')) return
    setSubmitting(true)
    setError(null)
    setPrompt(text)
    setNav('studio')
    try {
      setStages(
        idleStages.map((s, idx) => ({
          ...s,
          status: idx === 0 ? 'active' : 'pending',
          message: idx === 0 ? t('studio.understanding') : t('studio.queue'),
        })),
      )
      const { project, stages: serverStages, charge } = await api.generate(
        text,
        exampleId,
        activeWorkspaceIdRef.current,
      )
      pendingCreditRef.current.add(project.id)
      setProjects((prev) => [project, ...prev.filter((p) => p.id !== project.id)])
      setActiveId(project.id)
      setStages(serverStages)
      setChat([{ role: 'assistant', text: t('studio.buildingChat', { title: project.title }) }])
      const reported = Number(charge?.credits)
      const spent = Number.isFinite(reported) ? Math.max(0, reported) : need
      const current = settingsRef.current
      persistSettings({
        ...current,
        credits: Math.max(0, current.credits - spent),
      })
      void refreshBilling(billingScope).catch(() => undefined)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('studio.genFail'))
      setStages((prev) =>
        prev.map((s, idx) =>
          idx === 2 ? { ...s, status: 'error', message: t('studio.genFail') } : s,
        ),
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function runIterate(instruction: string, actionId?: string) {
    const text = instruction.trim()
    if (!text || !active || busy || activeBuilding) return
    const need = quoteIterateCredits(text)
    if (refuseIfShort(need, 'studio.noCreditsIterate')) return
    setBusy(true)
    setChat((prev) => [...prev, { role: 'user', text }])
    try {
      const result = applyMockIterate(active.html, text, active.template_id, actionId)
      if (!result.ok) {
        setChat((prev) => [...prev, { role: 'assistant', text: t('iter.unsupported') }])
        return
      }
      const localStamp = new Date().toISOString()
      // Optimistic preview update — iframe remounts via key; don't wait on Blobs.
      setProjects((prev) =>
        prev.map((p) =>
          p.id === active.id
            ? {
                ...p,
                html: result.html,
                template_id: p.template_id || active.template_id,
                status: 'ready',
                progress: 100,
                updated_at: localStamp,
              }
            : p,
        ),
      )
      const { project, charge } = await api.updateProject(active.id, {
        html: result.html,
        charge: 'iterate',
        instruction: text,
      })
      const merged = {
        ...project,
        html: result.html,
        template_id: project.template_id || active.template_id,
        status: 'ready' as const,
        progress: 100,
        updated_at: project.updated_at || localStamp,
      }
      setProjects((prev) => prev.map((p) => (p.id === merged.id ? merged : p)))
      setActiveId(merged.id)
      const spent = Math.max(0, Number(charge?.credits) || 2)
      setChat((prev) => [
        ...prev,
        {
          role: 'assistant',
          text:
            locale === 'en'
              ? `Applied: ${t(`iter.note.${result.noteId}`)}. −${spent} Credits (Mock).`
              : `已应用：${t(`iter.note.${result.noteId}`)}。−${spent} Credits（Mock）。`,
        },
      ])
      const current = settingsRef.current
      persistSettings({ ...current, credits: Math.max(0, current.credits - spent) })
      setIterateInput('')
      void refreshBilling(billingScope).catch(() => undefined)
    } catch (e) {
      setChat((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: e instanceof Error ? e.message : locale === 'en' ? 'Iterate failed' : '迭代失败',
        },
      ])
    } finally {
      setBusy(false)
    }
  }

  function setPlan(plan: PlanId) {
    const current = settingsRef.current
    if (current.plan === plan || planBusy.current) return
    planBusy.current = true

    const upgrading = PLAN_RANK[plan] > PLAN_RANK[current.plan]
    const grant = upgrading ? PLAN_CREDIT_GRANT[plan] : 0

    void (async () => {
      try {
        if (grant > 0) {
          await api.topUp(grant, `Mock plan grant · ${plan}`)
        }
        const latest = settingsRef.current
        persistSettings({
          ...latest,
          plan,
          credits: latest.credits + grant,
        })
        if (grant > 0) {
          setError(t('billing.upgradeGrant', { plan: planName(plan), n: String(grant) }))
          await refreshBilling(billingScope)
        } else {
          setError(null)
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : t('studio.genFail'))
      } finally {
        planBusy.current = false
      }
    })()
  }

  async function resetData() {
    const where = storage === 'online' ? 'online' : 'local'
    const confirmKey = where === 'online' ? 'settings.resetConfirmOnline' : 'settings.resetConfirmLocal'
    if (!window.confirm(t(confirmKey))) return
    setResetting(true)
    setResetNote(null)
    setError(null)
    try {
      const state = await api.resetData()
      const cleared = state.storage === 'online' ? 'online' : 'local'
      setStorage(cleared)
      pendingCreditRef.current.clear()
      setProjects([])
      setActiveId(null)
      setStages(idleStages)
      setChat([])
      setPrompt('')
      setIterateInput('')
      setBillingEntries([])
      setBillingScope('all')
      setWorkspaces(state.workspaces)
      setActiveWorkspaceId(state.active_id || DEFAULT_WORKSPACE_ID)
      setResetNote({
        ok: true,
        text: t(cleared === 'online' ? 'settings.resetOkOnline' : 'settings.resetOkLocal'),
      })
    } catch {
      setResetNote({ ok: false, text: t('settings.resetFail') })
    } finally {
      setResetting(false)
    }
  }

  function toggleSkill(id: SkillId) {
    persistSettings({
      ...settings,
      skills: { ...settings.skills, [id]: !settings.skills[id] },
    })
  }

  function mockTopUp(amount: number) {
    const current = settingsRef.current
    if (current.plan === 'free') {
      setError(t('billing.topupNeedPaid'))
      return
    }
    if (planBusy.current) return
    planBusy.current = true
    void (async () => {
      try {
        const bonus = amount >= 500 ? Math.floor(amount * 0.2) : 0
        const total = amount + bonus
        await api.topUp(total, bonus ? `Mock top-up +${bonus} bonus` : 'Mock top-up')
        const latest = settingsRef.current
        persistSettings({ ...latest, credits: latest.credits + total })
        setError(t('billing.topupOk', { n: String(total) }))
        await refreshBilling(billingScope)
      } catch (err) {
        setError(err instanceof Error ? err.message : t('studio.genFail'))
      } finally {
        planBusy.current = false
      }
    })()
  }

  function planButtonLabel(id: PlanId) {
    if (settings.plan === id) return t('billing.current')
    if (PLAN_RANK[id] > PLAN_RANK[settings.plan]) return t('billing.upgrade')
    if (PLAN_RANK[id] < PLAN_RANK[settings.plan]) return t('billing.downgrade')
    return t('billing.switch')
  }

  function billingActionLabel(action: string, note?: string) {
    if (action === 'topup' && /plan grant/i.test(String(note || ''))) {
      return t('billing.action.plan')
    }
    const key = `billing.action.${action}`
    const label = t(key)
    return label === key ? action : label
  }

  function billingWorkspaceLabel(entry: BillingEntry) {
    if (entry.action === 'topup') return '—'
    if (!entry.workspace_id && !entry.workspace_name) return '—'
    const ws = workspaces.find((w) => w.id === entry.workspace_id)
    if (ws) return displayWorkspaceName(ws)
    const base = String(entry.workspace_name || entry.workspace_id || '')
    if (!base) return '—'
    if (base === 'Steven Workspace' || base.toLowerCase() === 'steven') return t('ws.defaultName')
    return `${workspaceBaseName(base)}${t('ws.suffix')}`
  }

  useEffect(() => {
    if (bootstrapped.current) return
    if (!boardReady) return
    const exampleId = searchParams.get('example') || undefined
    const promptParam = searchParams.get('prompt') || undefined
    if (!exampleId && !promptParam) return
    const fromCatalog = exampleId ? getTemplate(exampleId, t) : undefined
    const text = (promptParam || fromCatalog?.prompt || '').trim()
    if (!text) return
    bootstrapped.current = true
    setNav('studio')
    setSearchParams({}, { replace: true })
    void runGenerate(text, exampleId || fromCatalog?.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, t, boardReady])

  function workspaceBaseName(name: string) {
    return name
      .trim()
      .replace(/\s*的工作区$/u, '')
      .replace(/\s*workspace$/i, '')
      .trim()
  }

  function displayWorkspaceName(ws: Workspace) {
    if (
      ws.id === DEFAULT_WORKSPACE_ID ||
      ws.name === 'Steven Workspace' ||
      workspaceBaseName(ws.name).toLowerCase() === 'steven'
    ) {
      return t('ws.defaultName')
    }
    const base = workspaceBaseName(ws.name)
    return base ? `${base}${t('ws.suffix')}` : ws.name
  }

  function toStoredWorkspaceName(raw: string) {
    const base = workspaceBaseName(raw)
    if (!base) return ''
    // Persist a language-neutral base; UI adds localized suffix on display.
    return base
  }

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId)

  const navBtn = (id: NavId, label: string) => (
    <button
      key={id}
      type="button"
      className={`side-link ${nav === id ? 'active' : ''}`}
      onClick={() => setNav(id)}
      title={label}
    >
      {!collapsed ? label : label.slice(0, 1)}
    </button>
  )

  const selectStyle = {
    border: '1px solid var(--line)',
    borderRadius: 10,
    padding: '10px 12px',
    background: 'rgba(255,255,255,0.03)',
    color: 'inherit',
  } as const

  return (
    <div className="app-shell dashboard-shell">
      <Topbar variant="dashboard" />
      <div className={`workspace ${collapsed ? 'collapsed' : ''}`}>
        <aside className="sidebar dash-sidebar">
          <div className="side-top">
            {!collapsed ? <div className="side-workspace-title">{t('side.workspace')}</div> : <span />}
            <button
              type="button"
              className="side-collapse"
              aria-label={collapsed ? t('nav.expand') : t('nav.collapse')}
              title={collapsed ? t('nav.expand') : t('nav.collapse')}
              onClick={() => setCollapsed((v) => !v)}
            >
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                <rect x="2.5" y="3" width="13" height="12" rx="2.5" stroke="currentColor" strokeWidth="1.5" />
                <path d="M7 3v12" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </button>
          </div>

          <div className="side-section">
            {!collapsed ? (
              <div className="ws-picker" ref={wsPickerRef}>
                <button
                  type="button"
                  className="ws-trigger"
                  aria-expanded={wsMenuOpen}
                  onClick={() => {
                    setWsMenuOpen((v) => !v)
                    setCreatingWs(false)
                  }}
                >
                  <span className="ws-avatar">
                    {(displayWorkspaceName(activeWorkspace || { id: activeWorkspaceId, name: '', created_at: '' }) || 'S').slice(0, 1)}
                  </span>
                  <strong>{activeWorkspace ? displayWorkspaceName(activeWorkspace) : t('ws.defaultName')}</strong>
                  <span className="ws-caret" aria-hidden>
                    ▾
                  </span>
                </button>
                {wsMenuOpen ? (
                  <div className="ws-menu">
                    {workspaces.map((ws) => (
                      <div
                        key={ws.id}
                        className={`ws-item ${ws.id === activeWorkspaceId ? 'active' : ''}`}
                      >
                        <button
                          type="button"
                          className="ws-item-main"
                          onClick={() => {
                            void (async () => {
                              const state = await api.setActiveWorkspace(ws.id)
                              setWorkspaces(state.workspaces)
                              setActiveWorkspaceId(state.active_id)
                              setActiveId(null)
                              setChat([])
                              setPrompt('')
                              setStages(idleStages)
                              setWsMenuOpen(false)
                              setCreatingWs(false)
                            })()
                          }}
                        >
                          <strong>{displayWorkspaceName(ws)}</strong>
                        </button>
                        {ws.id !== DEFAULT_WORKSPACE_ID ? (
                          <button
                            type="button"
                            className="ws-item-del"
                            title={t('ws.delete')}
                            aria-label={t('ws.delete')}
                            onClick={(e) => {
                              e.stopPropagation()
                              const label = displayWorkspaceName(ws)
                              if (!window.confirm(t('ws.deleteConfirm', { name: label }))) return
                              void (async () => {
                                try {
                                  const state = await api.deleteWorkspace(ws.id)
                                  setWorkspaces(state.workspaces)
                                  setActiveWorkspaceId(state.active_id)
                                  await refresh(state.active_id)
                                  setChat([])
                                  setPrompt('')
                                  setStages(idleStages)
                                  setCreatingWs(false)
                                  setWsMenuOpen(false)
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : t('ws.deleteBlocked'))
                                }
                              })()
                            }}
                          >
                            ×
                          </button>
                        ) : null}
                      </div>
                    ))}
                    {creatingWs ? (
                      <form
                        className="ws-create"
                        onSubmit={(e) => {
                          e.preventDefault()
                          const name = toStoredWorkspaceName(wsName)
                          if (!name) return
                          void (async () => {
                            try {
                              const created = await api.createWorkspace(name)
                              setWorkspaces(created.workspaces)
                              setActiveWorkspaceId(created.active_id)
                              setWsName('')
                              setCreatingWs(false)
                              setWsMenuOpen(false)
                              setActiveId(null)
                              setChat([])
                              setPrompt('')
                              setStages(idleStages)
                            } catch (err) {
                              const msg = err instanceof Error ? err.message : ''
                              setError(msg === 'duplicate_name' ? t('ws.duplicate') : msg || t('ws.duplicate'))
                            }
                          })()
                        }}
                      >
                        <input
                          value={wsName}
                          autoFocus
                          placeholder={t('ws.placeholder')}
                          onChange={(e) => setWsName(e.target.value)}
                        />
                        <button type="submit" className="btn btn-primary">
                          {t('ws.create')}
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        className="ws-new"
                        onClick={() => setCreatingWs(true)}
                      >
                        + {t('ws.create')}
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
            {workspaceOpen || collapsed ? (
              <div className="side-links">
                {navBtn('home', t('nav.home'))}
                {navBtn('studio', t('nav.studio'))}
                {navBtn('projects', t('nav.projects'))}
                {navBtn('resources', t('nav.resources'))}
                {navBtn('skills', t('nav.skills'))}
                {navBtn('schedules', t('nav.schedules'))}
              </div>
            ) : null}

            {!collapsed ? (
              <div className="side-building">
                <div className="side-building-head">
                  <span>{t('side.building')}</span>
                  {hasBuilding ? <em>{buildingProjects.length}</em> : null}
                </div>
                {hasBuilding ? (
                  <div className="side-building-list">
                    {buildingProjects.map((p) => {
                      const pct = Math.max(0, Math.min(100, Number(p.progress) || 0))
                      const activeStage =
                        p.stages?.find((s) => s.status === 'active')?.role ||
                        p.stages?.find((s) => s.status === 'pending')?.role ||
                        'Agent'
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={`side-building-item ${p.id === activeId ? 'active' : ''}`}
                          onClick={() => {
                            setActiveId(p.id)
                            if (p.stages?.length) setStages(p.stages)
                            setNav('studio')
                          }}
                        >
                          <strong>{p.title}</strong>
                          <span className="side-building-meta">
                            {activeStage} · {t('side.buildingPct', { pct: String(pct) })}
                          </span>
                          <span className="side-building-track" aria-hidden>
                            <span className="side-building-fill" style={{ width: `${pct}%` }} />
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div className="side-building-empty">{t('side.buildingEmpty')}</div>
                )}
              </div>
            ) : hasBuilding ? (
              <button
                type="button"
                className="side-building-collapsed"
                title={t('side.building')}
                onClick={() => setCollapsed(false)}
              >
                <span className="side-building-dot" aria-hidden />
                {buildingProjects.length}
              </button>
            ) : null}
          </div>

          <div className="side-footer">
            <div
              className={`credit-mini ${settings.credits < 6 ? 'depleted' : ''}`}
              onClick={() => setNav('billing')}
              role="button"
              tabIndex={0}
            >
              {!collapsed ? (
                <>
                  <strong>{planName(settings.plan)}</strong>
                  <span>{settings.credits} Credits</span>
                </>
              ) : (
                <span>{settings.credits}</span>
              )}
            </div>
            {navBtn('billing', t('nav.billing'))}
            {navBtn('settings', t('nav.settings'))}
            {navBtn('profile', t('nav.profile'))}
            <div className="status-pill">API {health}</div>
          </div>
        </aside>

        <section className="main dash-main">
          {error && nav !== 'studio' ? <p className="form-error">{error}</p> : null}
          {nav === 'home' ? (
            <div className="panel-block home-hero-panel">
              <h2 className="panel-title greet-title">
                {t('home.greet', { name: settings.displayName || 'Steven' })}
              </h2>
              <p className="panel-sub">{t('home.sub')}</p>
              <div className="home-quick">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={generateBusy || generateLocked}
                  onClick={() => {
                    const snake = getTemplate('snake', t)!
                    void runGenerate(snake.prompt, snake.id)
                  }}
                >
                  🐍 {t('home.genSnake')}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setNav('studio')}>
                  {t('home.openStudio')}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setNav('settings')}>
                  {t('home.optionalKey')}
                </button>
              </div>
              <TemplateGallery
                busy={generateBusy || generateLocked}
                title={t('gallery.homeTitle')}
                subtitle={t('gallery.homeSub')}
                onPick={(item) => void runGenerate(item.prompt, item.id)}
              />
            </div>
          ) : null}

          {nav === 'studio' ? (
            <>
              <div className="prompt-card">
                <div className="prompt-row">
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder={t('studio.placeholder')}
                    disabled={generateBusy || generateLocked}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={generateBusy || generateLocked || !prompt.trim()}
                    onClick={() => runGenerate(prompt)}
                  >
                    {generateBusy || activeBuilding ? t('studio.running') : t('studio.generate')}
                  </button>
                </div>
                <div className="examples">
                  {templates.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      className={`example ${ex.featured ? 'featured' : ''}`}
                      disabled={generateBusy || generateLocked}
                      onClick={() => runGenerate(ex.prompt, ex.id)}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
                {error ? <p className="form-error">{error}</p> : null}
              </div>

              <div className="stage-card">
                <div className="stage-title">{t('studio.pipeline')}</div>
                <div className="stages">
                  {stages.map((s) => (
                    <div key={s.id} className={`stage ${s.status}`}>
                      <div className="role">{s.role}</div>
                      <div className="msg">{s.message}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="preview-card">
                <div className="preview-toolbar">
                  <strong>{t('studio.preview')}</strong>
                  <span className="status-pill">
                    {active
                      ? (active.status || 'ready') === 'building'
                        ? `${t('side.building')} ${Math.max(0, Math.min(100, Number(active.progress) || 0))}%`
                        : `${active.template_id || 'app'} · ${active.mode} · ${t('billing.projectCredits', { n: String(Math.max(0, Number(active.credits_used) || 0)) })}`
                      : t('studio.waiting')}
                  </span>
                </div>
                {active?.html ? (
                  <iframe
                    // Remount only when document bytes change — not on progress ticks.
                    key={`${active.id}:${previewDocKey(active.html)}`}
                    className="preview-frame"
                    title={active.title}
                    sandbox="allow-scripts"
                    srcDoc={active.html}
                  />
                ) : (
                  <div className="preview-empty" style={{ whiteSpace: 'pre-line' }}>
                    {t('studio.empty')}
                  </div>
                )}
              </div>

              <div className="chat-card">
                <div className="stage-title">{t('studio.chatTitle')}</div>
                <p className="panel-sub" style={{ marginTop: 0 }}>
                  {t('studio.chatSub')}
                </p>
                <div className="chat-log">
                  {chat.length === 0 ? (
                    <div className="chat-empty">{t('studio.chatEmpty')}</div>
                  ) : (
                    chat.map((m, idx) => (
                      <div key={idx} className={`chat-bubble ${m.role}`}>
                        {m.text}
                      </div>
                    ))
                  )}
                </div>
                <div className="examples">
                  {iterateChips.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      className="example"
                      disabled={busy || activeBuilding || iterateLocked || !active}
                      onClick={() => {
                        setIterateInput(chip.prompt)
                        void runIterate(chip.prompt, chip.id)
                      }}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
                <div className="prompt-row" style={{ marginTop: 10 }}>
                  <textarea
                    value={iterateInput}
                    onChange={(e) => setIterateInput(e.target.value)}
                    placeholder={t('studio.iteratePlaceholder')}
                    disabled={busy || activeBuilding || iterateLocked || !active}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || activeBuilding || iterateLocked || !active || !iterateInput.trim()}
                    onClick={() => runIterate(iterateInput)}
                  >
                    {t('studio.apply')}
                  </button>
                </div>
              </div>
            </>
          ) : null}

          {nav === 'projects' ? (
            <div className="panel-block">
              <h2 className="panel-title">{t('projects.title')}</h2>
              <p className="panel-sub">{t('projects.sub')}</p>
              {visibleProjects.length === 0 ? (
                <div className="empty-side">{t('projects.empty')}</div>
              ) : (
                <div className="project-card-grid">
                  {visibleProjects.map((p) => {
                    const meta = findTemplateMeta(p.template_id || '')
                    return (
                      <div
                        key={p.id}
                        className={`project-card ${p.id === activeId ? 'active' : ''}`}
                      >
                        <button
                          type="button"
                          className="project-card-main"
                          onClick={() => {
                            setActiveId(p.id)
                            if (p.stages?.length) setStages(p.stages)
                            setNav('studio')
                          }}
                        >
                          <div
                            className="project-card-cover"
                            style={
                              meta?.cover
                                ? { backgroundImage: `url(${meta.cover})` }
                                : { background: meta?.accent || 'linear-gradient(145deg,#1a1d2a,#4267ff55)' }
                            }
                          >
                            <span className="template-cover-shade" aria-hidden />
                          </div>
                          <div className="project-card-body">
                            <strong>{p.title}</strong>
                            <span>{new Date(p.created_at).toLocaleString(locale)}</span>
                            <em>
                              {(p.status || 'ready') === 'building'
                                ? `${t('side.building')} ${Math.max(0, Math.min(100, Number(p.progress) || 0))}%`
                                : `${p.template_id || 'app'} · ${p.mode}`}
                            </em>
                            <span className="project-credits">
                              {t('projects.credits', { n: String(Math.max(0, Number(p.credits_used) || 0)) })}
                            </span>
                          </div>
                        </button>
                        <button
                          type="button"
                          className="project-card-del"
                          title={t('projects.delete')}
                          aria-label={t('projects.delete')}
                          onClick={() => {
                            if (!window.confirm(t('projects.deleteConfirm', { name: p.title }))) return
                            void (async () => {
                              try {
                                await api.deleteProject(p.id)
                                setProjects((prev) => prev.filter((item) => item.id !== p.id))
                                if (activeId === p.id) {
                                  setActiveId(null)
                                  setChat([])
                                  setPrompt('')
                                  setStages(idleStages)
                                }
                              } catch (err) {
                                setError(err instanceof Error ? err.message : t('studio.genFail'))
                              }
                            })()
                          }}
                        >
                          {t('projects.delete')}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : null}

          {nav === 'resources' ? (
            <div className="panel-block">
              <TemplateGallery
                busy={generateBusy || generateLocked}
                title={t('gallery.resourcesTitle')}
                subtitle={t('gallery.resourcesSub')}
                onPick={(item) => void runGenerate(item.prompt, item.id)}
              />
            </div>
          ) : null}

          {nav === 'skills' ? (
            <div className="panel-block">
              <h2 className="panel-title">{t('skills.title')}</h2>
              <p className="panel-sub">{t('skills.sub')}</p>
              <div className="skill-grid">
                {SKILL_META.map((sk) => (
                  <label key={sk.id} className="skill-card">
                    <div>
                      <strong>{sk.name}</strong>
                      <p>{t(`skill.${sk.id}.desc`)}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={!!settings.skills[sk.id]}
                      onChange={() => toggleSkill(sk.id)}
                    />
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          {nav === 'schedules' ? (
            <div className="panel-block">
              <h2 className="panel-title">{t('schedules.title')}</h2>
              <p className="panel-sub">{t('schedules.sub')}</p>
              <div className="mock-table">
                <div className="mock-row head">
                  <span>{t('schedules.hTask')}</span>
                  <span>{t('schedules.hFreq')}</span>
                  <span>{t('schedules.hStatus')}</span>
                </div>
                <div className="mock-row">
                  <span>{t('schedules.r1t')}</span>
                  <span>{t('schedules.r1f')}</span>
                  <span>{t('schedules.r1s')}</span>
                </div>
                <div className="mock-row">
                  <span>{t('schedules.r2t')}</span>
                  <span>{t('schedules.r2f')}</span>
                  <span>{t('schedules.r2s')}</span>
                </div>
                <div className="mock-row">
                  <span>{t('schedules.r3t')}</span>
                  <span>{t('schedules.r3f')}</span>
                  <span>{t('schedules.r3s')}</span>
                </div>
              </div>
            </div>
          ) : null}

          {nav === 'billing' ? (
            <div className="panel-block">
              <h2 className="panel-title">{t('billing.title')}</h2>
              <p className="panel-sub">
                {t('billing.sub', { credits: settings.credits, plan: planName(settings.plan) })}
              </p>
              <div className="promo-banner">{t('billing.promo')}</div>
              {settings.credits < 6 ? (
                <div className="promo-banner billing-low">
                  {settings.plan === 'free' ? t('billing.lowBannerFree') : t('billing.lowBanner')}
                </div>
              ) : null}
              <div className="plan-grid">
                {(Object.keys(PLAN_META) as PlanId[]).map((id) => {
                  const plan = PLAN_META[id]
                  const isCurrent = settings.plan === id
                  const isUpgrade = PLAN_RANK[id] > PLAN_RANK[settings.plan]
                  return (
                    <div key={id} className={`plan-card ${isCurrent ? 'active' : ''}`}>
                      <h3>{planName(id)}</h3>
                      <div className="plan-price">{plan.price}</div>
                      <div className="plan-credits">{plan.credits}</div>
                      <ul>
                        {planPerks(id).map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        className={`btn ${isUpgrade ? 'btn-primary' : 'btn-secondary'}`}
                        disabled={isCurrent}
                        onClick={() => setPlan(id)}
                      >
                        {planButtonLabel(id)}
                      </button>
                    </div>
                  )
                })}
              </div>
              {settings.plan === 'free' ? (
                <p className="panel-sub">{t('billing.topupLocked')}</p>
              ) : (
                <div className="topup-row">
                  <span>{t('billing.topup')}</span>
                  <button type="button" className="btn btn-secondary" onClick={() => mockTopUp(100)}>
                    +100
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => mockTopUp(500)}>
                    +500
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => mockTopUp(2000)}>
                    +2000
                  </button>
                </div>
              )}

              <div className="billing-usage">
                <div className="billing-usage-head">
                  <div>
                    <h3>{t('billing.usageTitle')}</h3>
                    <p className="panel-sub" style={{ marginTop: 4 }}>
                      {t('billing.usageSub')}
                    </p>
                  </div>
                  <div className="billing-scope">
                    <button
                      type="button"
                      className={`btn btn-ghost ${billingScope === 'all' ? 'active-scope' : ''}`}
                      onClick={() => setBillingScope('all')}
                    >
                      {t('billing.filterAll')}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-ghost ${billingScope === 'active' ? 'active-scope' : ''}`}
                      onClick={() => setBillingScope('active')}
                    >
                      {t('billing.filterActive')}
                    </button>
                  </div>
                </div>
                {billingEntries.length === 0 ? (
                  <div className="empty-side">{t('billing.empty')}</div>
                ) : (
                  <div className="mock-table billing-table">
                    <div className="mock-row head">
                      <span>{t('billing.hWhen')}</span>
                      <span>{t('billing.hWorkspace')}</span>
                      <span>{t('billing.hProject')}</span>
                      <span>{t('billing.hAction')}</span>
                      <span>{t('billing.hCredits')}</span>
                    </div>
                    {billingEntries.map((entry) => {
                      const sign = entry.direction === 'credit' ? '+' : '−'
                      return (
                        <div key={entry.id} className="mock-row">
                          <span>{new Date(entry.created_at).toLocaleString(locale)}</span>
                          <span>{billingWorkspaceLabel(entry)}</span>
                          <span>{entry.project_title || '—'}</span>
                          <span>{billingActionLabel(entry.action, entry.note)}</span>
                          <span className={entry.direction === 'credit' ? 'credit-plus' : 'credit-minus'}>
                            {sign}
                            {entry.credits}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {nav === 'settings' ? (
            <div className="panel-block">
              <h2 className="panel-title">{t('settings.title')}</h2>
              <p className="panel-sub">{t('settings.sub')}</p>
              <div className="form-grid" style={{ marginBottom: 14 }}>
                <label>
                  {t('settings.theme')}
                  <select
                    value={settings.theme}
                    onChange={(e) =>
                      persistSettings({
                        ...settings,
                        theme: e.target.value as AppSettings['theme'],
                      })
                    }
                    style={selectStyle}
                  >
                    <option value="christmas">{t('settings.themeXmas')}</option>
                    <option value="classic-dark">{t('settings.themeClassic')}</option>
                  </select>
                </label>
                <label>
                  {t('settings.locale')}
                  <select
                    value={locale}
                    onChange={(e) => {
                      const next = e.target.value as LocaleId
                      setLocale(next)
                      persistSettings({ ...settings, locale: next })
                    }}
                    style={selectStyle}
                  >
                    <option value="zh-CN">中文</option>
                    <option value="en">English</option>
                  </select>
                </label>
              </div>
              <div className="form-grid">
                <label>
                  {t('settings.provider')}
                  <select
                    value={matchProvider(settings.llm.provider, settings.llm.apiBase).id}
                    onChange={(e) => {
                      const next = LLM_PROVIDERS.find((p) => p.id === e.target.value) || LLM_PROVIDERS[0]
                      persistSettings({
                        ...settings,
                        llm: {
                          ...settings.llm,
                          provider: next.name,
                          apiBase: next.apiBase,
                          model: next.models[0],
                        },
                      })
                    }}
                    style={selectStyle}
                  >
                    {LLM_PROVIDERS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t('settings.model')}
                  <select
                    value={settings.llm.model}
                    onChange={(e) =>
                      persistSettings({ ...settings, llm: { ...settings.llm, model: e.target.value } })
                    }
                    style={selectStyle}
                  >
                    {matchProvider(settings.llm.provider, settings.llm.apiBase).models.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                    {matchProvider(settings.llm.provider, settings.llm.apiBase).models.includes(
                      settings.llm.model,
                    ) ? null : (
                      <option value={settings.llm.model}>{settings.llm.model}</option>
                    )}
                  </select>
                </label>
                <label>
                  {t('settings.apiBase')}
                  <input
                    value={settings.llm.apiBase}
                    onChange={(e) =>
                      persistSettings({ ...settings, llm: { ...settings.llm, apiBase: e.target.value } })
                    }
                  />
                </label>
                <label>
                  {t('settings.apiKey')}
                  <input
                    type="password"
                    value={settings.llm.apiKey}
                    placeholder={matchProvider(settings.llm.provider, settings.llm.apiBase).keyHint}
                    onChange={(e) =>
                      persistSettings({ ...settings, llm: { ...settings.llm, apiKey: e.target.value } })
                    }
                  />
                </label>
              </div>
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={settings.llm.enabled}
                  onChange={(e) =>
                    persistSettings({ ...settings, llm: { ...settings.llm, enabled: e.target.checked } })
                  }
                />
                {t('settings.enableLlm')}
              </label>
              <p className="panel-sub">
                {t('settings.keyStatus', {
                  status: maskKey(settings.llm.apiKey, t('settings.keyNone')),
                })}
              </p>
              <div className="reset-box">
                <h3>{t('settings.resetTitle')}</h3>
                <p className="panel-sub">
                  {t(
                    storage === 'online'
                      ? 'settings.resetHintOnline'
                      : storage === 'local'
                        ? 'settings.resetHintLocal'
                        : 'settings.resetHint',
                  )}
                </p>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={resetting || storage == null}
                  onClick={() => void resetData()}
                >
                  {t('settings.reset')}
                </button>
                {resetNote ? (
                  <p className={resetNote.ok ? 'reset-note' : 'form-error'}>{resetNote.text}</p>
                ) : null}
              </div>
            </div>
          ) : null}

          {nav === 'profile' ? (
            <div className="panel-block">
              <h2 className="panel-title">{t('profile.title')}</h2>
              <div className="form-grid">
                <label>
                  {t('profile.name')}
                  <input
                    value={settings.displayName}
                    onChange={(e) => persistSettings({ ...settings, displayName: e.target.value })}
                  />
                </label>
                <label>
                  {t('profile.plan')}
                  <input value={planName(settings.plan)} readOnly />
                </label>
                <label>
                  {t('profile.credits')}
                  <input value={String(settings.credits)} readOnly />
                </label>
              </div>
              <p className="panel-sub">{t('profile.note')}</p>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  )
}
