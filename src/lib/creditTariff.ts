/** Keep in sync with server/billing.mjs mock tariff. */

const TEMPLATE_WEIGHT: Record<string, number> = {
  snake: 3,
  ledger: 2,
  'trade-shop': 4,
  ppt: 3,
  mortgage: 2,
  profile: 2,
  counter: 1,
}

export const GENERATE_CREDIT_MIN = 6
export const ITERATE_CREDIT_MIN = 2

/** Same route order as server/generate.mjs pickTemplate, without reading HTML. */
export function guessTemplateId(prompt = '', exampleId?: string) {
  const p = `${exampleId || ''} ${prompt}`.toLowerCase()
  if (exampleId === 'ledger' || /记账|账本|ledger|expense|收支/.test(p)) return 'ledger'
  if (exampleId === 'trade-shop' || /外贸|独立站|询盘|b2b|export shop|店铺/.test(p)) return 'trade-shop'
  if (exampleId === 'ppt' || /ppt|幻灯|演示稿|slides|powerpoint/.test(p)) return 'ppt'
  if (exampleId === 'snake' || /贪吃蛇|snake/.test(p)) return 'snake'
  if (exampleId === 'mortgage' || /房贷|月供|抵押|mortgage|loan/.test(p)) return 'mortgage'
  if (exampleId === 'profile' || /主页|个人站|landing|portfolio|简历/.test(p)) return 'profile'
  return 'counter'
}

export function quoteGenerateCredits(prompt = '', templateId = 'counter') {
  const weight = TEMPLATE_WEIGHT[templateId] ?? 2
  const lengthFee = Math.min(4, Math.floor(String(prompt).trim().length / 40))
  return Math.max(GENERATE_CREDIT_MIN, Math.min(16, GENERATE_CREDIT_MIN + weight + lengthFee))
}

export function quoteIterateCredits(instruction = '') {
  const lengthFee = Math.min(3, Math.floor(String(instruction).trim().length / 24))
  return Math.max(ITERATE_CREDIT_MIN, Math.min(6, ITERATE_CREDIT_MIN + lengthFee))
}
