export type PlanId = 'free' | 'pro' | 'plus'

export type LlmConfig = {
  provider: string
  model: string
  apiBase: string
  apiKey: string
  enabled: boolean
}

export type SkillId = 'seo' | 'i18n' | 'qa-gate' | 'deploy-check' | 'inquiry-crm'

export type UiTheme = 'classic-dark' | 'christmas'

export type LocaleId = 'zh-CN' | 'en'

export type AppSettings = {
  plan: PlanId
  credits: number
  llm: LlmConfig
  skills: Record<SkillId, boolean>
  displayName: string
  theme: UiTheme
  locale: LocaleId
}

const KEY = 'steven-atoms-demo.settings.v1'

/** Monthly credit pack granted when Mock-switching onto that plan. */
export const PLAN_CREDIT_GRANT: Record<PlanId, number> = {
  free: 200,
  pro: 2000,
  plus: 8000,
}

export const PLAN_RANK: Record<PlanId, number> = {
  free: 0,
  pro: 1,
  plus: 2,
}

export const PLAN_META: Record<
  PlanId,
  { name: string; price: string; credits: string; perks: string[] }
> = {
  free: {
    name: '普通会员 Free',
    price: '$0 / mo',
    credits: '200 credits / mo',
    perks: ['入门额度（用完可升档）', '基础模板', '社区支持'],
  },
  pro: {
    name: 'Pro',
    price: '$20 / mo',
    credits: '2,000 credits / mo',
    perks: ['真模型通道（预留）', '私有项目标记', '赛马 2 路', '邮件支持'],
  },
  plus: {
    name: 'Plus',
    price: '$60 / mo',
    credits: '8,000 credits / mo',
    perks: ['更高并发', '赛马 3 路', '优先新模型', '专属成功率看板'],
  },
}

export const SKILL_META: { id: SkillId; name: string; desc: string }[] = [
  { id: 'seo', name: 'SEO Pack', desc: '生成页补 meta / 标题结构建议（Mock）' },
  { id: 'i18n', name: 'I18n Switch', desc: '界面中英切换（已接入）' },
  { id: 'qa-gate', name: 'QA Gate', desc: '生成后跑基础可点击检查清单（Mock）' },
  { id: 'deploy-check', name: 'Deploy Check', desc: '上线前检查清单（Mock）' },
  { id: 'inquiry-crm', name: 'Inquiry CRM', desc: '外贸询盘字段增强（Mock）' },
]

const defaults: AppSettings = {
  plan: 'free',
  credits: 200,
  llm: {
    provider: 'DeepSeek',
    model: 'deepseek-flash',
    apiBase: 'https://api.deepseek.com',
    apiKey: '',
    enabled: false,
  },
  skills: {
    seo: true,
    i18n: true,
    'qa-gate': true,
    'deploy-check': false,
    'inquiry-crm': true,
  },
  displayName: 'Steven',
  theme: 'christmas',
  locale: 'zh-CN',
}

/** Map retired preset ids saved by older builds onto the current catalog. */
function normalizeLlm(llm: AppSettings['llm']): AppSettings['llm'] {
  const next = { ...llm }
  const retiredDeepseek = next.model === 'deepseek-chat' || next.model === 'deepseek-reasoner'
  const mislabeled = next.provider === 'OpenAI-compatible' && next.apiBase.includes('deepseek.com')
  if (retiredDeepseek || mislabeled) {
    return {
      ...next,
      provider: 'DeepSeek',
      apiBase: 'https://api.deepseek.com',
      model: next.model === 'deepseek-reasoner' ? 'deepseek-v4-pro' : 'deepseek-flash',
    }
  }
  if (/^moonshot-v1-/.test(next.model)) {
    const global = next.apiBase.includes('moonshot.ai')
    return {
      ...next,
      provider: global ? 'Kimi (Global)' : '月之暗面 Kimi',
      apiBase: global ? 'https://api.moonshot.ai/v1' : 'https://api.moonshot.cn/v1',
      model: 'kimi-k3',
    }
  }
  if (next.model === 'glm-4' || next.model === 'glm-4-flash') {
    return {
      ...next,
      provider: '智谱 GLM',
      apiBase: 'https://open.bigmodel.cn/api/paas/v4',
      model: next.model === 'glm-4' ? 'glm-5.4' : 'glm-4-flash-250414',
    }
  }
  if (next.model === 'deepseek-ai/DeepSeek-V3') {
    return { ...next, model: 'deepseek-ai/DeepSeek-V3.2' }
  }
  if (next.model === 'Qwen/Qwen2.5-7B-Instruct') {
    return { ...next, model: 'Qwen/Qwen3.6-27B' }
  }
  if (next.provider === 'OpenRouter' && next.model === 'deepseek/deepseek-chat') {
    return { ...next, model: 'deepseek/deepseek-v3.2' }
  }
  return next
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...defaults, skills: { ...defaults.skills }, llm: { ...defaults.llm } }
    const parsed = JSON.parse(raw) as AppSettings
    return {
      ...defaults,
      ...parsed,
      llm: normalizeLlm({ ...defaults.llm, ...(parsed.llm || {}) }),
      skills: { ...defaults.skills, ...(parsed.skills || {}) },
    }
  } catch {
    return { ...defaults, skills: { ...defaults.skills }, llm: { ...defaults.llm } }
  }
}

export function saveSettings(next: AppSettings) {
  localStorage.setItem(KEY, JSON.stringify(next))
  window.dispatchEvent(new Event('steven-atoms-settings'))
}
