export type TemplateId = 'snake' | 'ledger' | 'trade-shop' | 'ppt' | 'mortgage' | 'profile'

export type TemplateMeta = {
  id: TemplateId
  accent: string
  icon: string
  /** Offline cover under /assets/templates/ */
  cover: string
  featured?: boolean
}

export type TemplateItem = TemplateMeta & {
  label: string
  prompt: string
  blurb: string
  tag: string
}

/** Visual/meta only — copy comes from i18n. Covers are local JPGs. */
export const TEMPLATE_META: TemplateMeta[] = [
  {
    id: 'snake',
    accent: 'linear-gradient(145deg,#0b3d2e,#1faa6c 55%,#9dffb0)',
    icon: '🐍',
    cover: '/assets/templates/snake.jpg',
    featured: true,
  },
  {
    id: 'ledger',
    accent: 'linear-gradient(145deg,#3b2208,#e09a3e 60%,#ffe0a8)',
    icon: '¥',
    cover: '/assets/templates/ledger.jpg',
  },
  {
    id: 'trade-shop',
    accent: 'linear-gradient(145deg,#0c1d4a,#4267ff 55%,#9db0ff)',
    icon: '◎',
    cover: '/assets/templates/trade-shop.jpg',
  },
  {
    id: 'ppt',
    accent: 'linear-gradient(145deg,#3a0d2a,#e63946 55%,#ffd166)',
    icon: '▷',
    cover: '/assets/templates/ppt.jpg',
  },
  {
    id: 'mortgage',
    accent: 'linear-gradient(145deg,#1a1433,#7c6cff 55%,#d4ccff)',
    icon: '⌂',
    cover: '/assets/templates/mortgage.jpg',
  },
  {
    id: 'profile',
    accent: 'linear-gradient(145deg,#102018,#2ecc71 55%,#c8ffe0)',
    icon: '✦',
    cover: '/assets/templates/profile.jpg',
  },
]

/** @deprecated Prefer getTemplates(t); kept for id lookups of meta. */
export const TEMPLATE_CATALOG = TEMPLATE_META

export function findTemplateMeta(id: string) {
  return TEMPLATE_META.find((t) => t.id === id)
}

export function findTemplate(id: string) {
  return findTemplateMeta(id)
}

export function getTemplates(t: (key: string) => string): TemplateItem[] {
  return TEMPLATE_META.map((meta) => ({
    ...meta,
    label: t(`tpl.${meta.id}.label`),
    prompt: t(`tpl.${meta.id}.prompt`),
    blurb: t(`tpl.${meta.id}.blurb`),
    tag: t(`tpl.${meta.id}.tag`),
  }))
}

export function getTemplate(id: string, t: (key: string) => string): TemplateItem | undefined {
  const meta = findTemplateMeta(id)
  if (!meta) return undefined
  return {
    ...meta,
    label: t(`tpl.${meta.id}.label`),
    prompt: t(`tpl.${meta.id}.prompt`),
    blurb: t(`tpl.${meta.id}.blurb`),
    tag: t(`tpl.${meta.id}.tag`),
  }
}
