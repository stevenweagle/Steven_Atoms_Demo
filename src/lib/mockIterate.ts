/** Mock iterate: preset phrases per template. Open-ended text is declined. */

export type IterateChip = {
  id: string
  label: string
  prompt: string
}

const ACTIONS: Record<string, string[]> = {
  snake: ['slower', 'faster', 'bigger', 'green'],
  ledger: ['usd', 'sample', 'bigsum', 'dark'],
  'trade-shop': ['whatsapp', 'moq', 'extra', 'light'],
  ppt: ['qa', 'bigtitle', 'light', 'thanks'],
  mortgage: ['years20', 'total', 'rate', 'dark'],
  profile: ['skill', 'bigger', 'dark', 'mail'],
  counter: ['step5', 'title', 'dark', 'compact'],
}

/** True when this action's effect is already present in html. */
function alreadyApplied(html: string, noteId: string) {
  switch (noteId) {
    case 'snake.slower':
      return /setInterval\(tick,\s*280\)/.test(html)
    case 'snake.faster':
      return /setInterval\(tick,\s*90\)/.test(html)
    case 'snake.bigger':
      return /width="560"/.test(html) && /const cell = 26;/.test(html)
    case 'snake.green':
      return /ctx\.fillStyle = ['"]#1faa6c['"]/.test(html)
    case 'ledger.usd':
      return html.includes("return '$' + n.toFixed(2);")
    case 'ledger.sample':
      return html.includes('mock-ledger-sample')
    case 'ledger.bigsum':
      return html.includes('mock-ledger-big')
    case 'ledger.dark':
      return html.includes('mock-ledger-dark')
    case 'trade-shop.whatsapp':
      return html.includes('mock-wa')
    case 'trade-shop.moq':
      return /MOQ 50/.test(html) && !/MOQ 200/.test(html)
    case 'trade-shop.extra':
      return html.includes('mock-sku')
    case 'trade-shop.light':
      return html.includes('mock-shop-light')
    case 'ppt.qa':
      return html.includes('mock-qa-slide')
    case 'ppt.bigtitle':
      return html.includes('mock-ppt-title')
    case 'ppt.light':
      return html.includes('mock-ppt-light')
    case 'ppt.thanks':
      return html.includes('谢谢观看 · Steven Atoms Demo')
    case 'mortgage.years20':
      return /id="years" type="number" value="20"/.test(html)
    case 'mortgage.rate':
      return /id="rate" type="number" step="0\.01" value="2\.6"/.test(html)
    case 'mortgage.total':
      return html.includes('mock-total')
    case 'mortgage.dark':
      return html.includes('mock-loan-dark')
    case 'profile.skill':
      return html.includes('mock-skill')
    case 'profile.bigger':
      return html.includes('mock-profile-h1')
    case 'profile.dark':
      return html.includes('mock-profile-dark')
    case 'profile.mail':
      return html.includes('hello@steven-atoms.demo')
    case 'counter.step5':
      return /n \+= 5/.test(html) && /n -= 5/.test(html)
    case 'counter.title':
      return html.includes('互动计数器')
    case 'counter.dark':
      return html.includes('mock-counter-dark')
    case 'counter.compact':
      return html.includes('mock-counter-compact')
    default:
      return false
  }
}

export function iterateTemplateKey(templateId?: string) {
  if (templateId && ACTIONS[templateId]) return templateId
  return 'counter'
}

export function getIterateChips(
  templateId: string | undefined,
  t: (key: string) => string,
): IterateChip[] {
  const key = iterateTemplateKey(templateId)
  return ACTIONS[key].map((id) => ({
    id,
    label: t(`iter.${key}.${id}.label`),
    prompt: t(`iter.${key}.${id}.prompt`),
  }))
}

/** Netlify / git may serve templates with CRLF; normalize before matching. */
function normalizeHtml(html: string) {
  return String(html || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

function injectBeforeBodyEnd(html: string, marker: string, snippet: string) {
  if (html.includes(marker)) return html
  if (!/<\/body>/i.test(html)) return `${html}\n${snippet}`
  return html.replace(/<\/body>/i, `${snippet}</body>`)
}

function applyAction(html: string, templateId: string, action: string): string | null {
  const key = iterateTemplateKey(templateId)
  if (!ACTIONS[key].includes(action)) return null
  let next = normalizeHtml(html)

  if (key === 'snake' && action === 'slower') {
    return next.replace(/setInterval\(tick,\s*\d+\)/, 'setInterval(tick, 280)')
  }
  if (key === 'snake' && action === 'faster') {
    return next.replace(/setInterval\(tick,\s*\d+\)/, 'setInterval(tick, 90)')
  }
  if (key === 'snake' && action === 'bigger') {
    next = next.replace(/width="420"/, 'width="560"').replace(/height="420"/, 'height="560"')
    next = next.replace(/const cell = 20;/, 'const cell = 26;')
    return next
  }
  if (key === 'snake' && action === 'green') {
    const painted = next.replace(
      /ctx\.fillStyle = ['"]#4267ff['"];(\n\s*snake\.forEach)/,
      "ctx.fillStyle = '#1faa6c';$1",
    )
    if (painted !== next) return painted
    return next.replace(/ctx\.fillStyle = ['"]#4267ff['"];/, "ctx.fillStyle = '#1faa6c';")
  }

  if (key === 'ledger' && action === 'usd') {
    // Use a replacer fn — string replacements treat $' / $& as special.
    return next.replace(/return ['"]¥['"] \+ n\.toFixed\(2\);/, () => "return '$' + n.toFixed(2);")
  }
  if (key === 'ledger' && action === 'sample') {
    if (next.includes('mock-ledger-sample')) return next
    return next.replace(
      /render\(\);\n(\s*)<\/script>/,
      "items.unshift({ type: 'expense', note: '午餐', amount: 36 }); // mock-ledger-sample\n$1render();\n$1</script>",
    )
  }
  if (key === 'ledger' && action === 'bigsum') {
    return injectBeforeBodyEnd(
      next,
      'mock-ledger-big',
      '<style>.summary b{font-size:22px!important}</style><!-- mock-ledger-big -->',
    )
  }
  if (key === 'ledger' && action === 'dark') {
    return injectBeforeBodyEnd(
      next,
      'mock-ledger-dark',
      '<style>body{background:#12141c!important;color:#f2f2f2!important}.card{background:#1c2030!important;color:#f2f2f2!important;border-color:#333!important}.summary div{background:#12141c!important}input,select{background:#111!important;color:#fff!important}</style><!-- mock-ledger-dark -->',
    )
  }

  if (key === 'trade-shop' && action === 'whatsapp') {
    return injectBeforeBodyEnd(
      next,
      'mock-wa',
      '<a class="mock-wa" href="https://wa.me/8613800138000" style="display:block;max-width:960px;margin:0 auto 24px;text-align:center;color:#25d366;font-weight:700">WhatsApp 询盘</a><!-- mock-wa -->',
    )
  }
  if (key === 'trade-shop' && action === 'moq') {
    return next.replace(/MOQ 200/g, 'MOQ 50')
  }
  if (key === 'trade-shop' && action === 'extra') {
    if (next.includes('mock-sku')) return next
    return next.replace(
      '</section>',
      '<article class="card mock-sku"><h3>Cable Assembly</h3><p>UL listed · MOQ 100</p><div class="price">FOB $1.15 / pc</div></article></section>',
    )
  }
  if (key === 'trade-shop' && action === 'light') {
    return injectBeforeBodyEnd(
      next,
      'mock-shop-light',
      '<style>body{background:#f4f6fb!important;color:#12141c!important}.lead,.card p{color:#445!important}.card{background:#fff!important;border-color:#e4e7f0!important}.tag{color:#3451d1!important}</style><!-- mock-shop-light -->',
    )
  }

  if (key === 'ppt' && action === 'qa') {
    if (next.includes('mock-qa-slide')) return next
    return next.replace(
      /let i = 0;/,
      "slides.push({ html: '<h2>Q&A</h2><p class=\"mock-qa-slide\">欢迎提问，可现场翻到本页。</p>' });\n    let i = 0;",
    )
  }
  if (key === 'ppt' && action === 'bigtitle') {
    return injectBeforeBodyEnd(
      next,
      'mock-ppt-title',
      '<style>.slide h1{font-size:48px!important}</style><!-- mock-ppt-title -->',
    )
  }
  if (key === 'ppt' && action === 'light') {
    return injectBeforeBodyEnd(
      next,
      'mock-ppt-light',
      '<style>body{background:#eef1f6!important;color:#12141c!important}.slide{background:#fff!important;color:#12141c!important;border-color:#e4e7f0!important}.slide p,.slide li,.nav span,.note{color:#445!important}</style><!-- mock-ppt-light -->',
    )
  }
  if (key === 'ppt' && action === 'thanks') {
    return next.replace(/Thanks — Steven Atoms Demo/g, '谢谢观看 · Steven Atoms Demo')
  }

  if (key === 'mortgage' && action === 'years20') {
    return next.replace(
      /id="years" type="number" value="30"/,
      'id="years" type="number" value="20"',
    )
  }
  if (key === 'mortgage' && action === 'rate') {
    return next.replace(
      /id="rate" type="number" step="0\.01" value="3\.1"/,
      'id="rate" type="number" step="0.01" value="2.6"',
    )
  }
  if (key === 'mortgage' && action === 'total') {
    if (next.includes('mock-total')) return next
    return next.replace(
      /document\.getElementById\('out'\)\.textContent = '每月还款约 ¥' \+ m\.toFixed\(2\);/,
      "document.getElementById('out').textContent = '每月还款约 ¥' + m.toFixed(2) + ' · 总还款约 ¥' + (m * n).toFixed(0); // mock-total",
    )
  }
  if (key === 'mortgage' && action === 'dark') {
    return injectBeforeBodyEnd(
      next,
      'mock-loan-dark',
      '<style>body{background:#12141c!important}.card{background:#1c2030!important;color:#f2f2f2!important;border-color:#333!important}label{color:#aaa!important}input{background:#111!important;color:#fff!important;border-color:#444!important}</style><!-- mock-loan-dark -->',
    )
  }

  if (key === 'profile' && action === 'skill') {
    if (next.includes('mock-skill')) return next
    if (next.includes('class="skills"')) {
      return next.replace(
        /(<div class="skills">[\s\S]*?)(<\/div>)/,
        '$1<span class="mock-skill">Python</span>$2',
      )
    }
    return next.replace(
      /<\/div>\n(\s*)<a class="cta"/,
      '</div>\n$1<span class="mock-skill">Python</span>\n$1<a class="cta"',
    )
  }
  if (key === 'profile' && action === 'bigger') {
    return injectBeforeBodyEnd(
      next,
      'mock-profile-h1',
      '<style>h1{font-size:56px!important}</style><!-- mock-profile-h1 -->',
    )
  }
  if (key === 'profile' && action === 'dark') {
    return injectBeforeBodyEnd(
      next,
      'mock-profile-dark',
      '<style>body{background:#12141c!important;color:#f4f6fb!important}.role{color:#b7c0d4!important}.skills span{background:#1c2030!important;color:#f4f6fb!important;border-color:#333!important}.tag{background:rgba(66,103,255,.2)!important;color:#c9d4ff!important}</style><!-- mock-profile-dark -->',
    )
  }
  if (key === 'profile' && action === 'mail') {
    return next
      .replace(/>联系我<\/a>/, '>hello@steven-atoms.demo</a>')
      .replace(
        /已收到，演示环境不会真发邮件。/,
        '已记下 hello@steven-atoms.demo，演示环境不会真发邮件。',
      )
  }

  if (key === 'counter' && action === 'step5') {
    return next.replace(/n \+= 1/g, 'n += 5').replace(/n -= 1/g, 'n -= 5')
  }
  if (key === 'counter' && action === 'title') {
    return next.replace(/Generated Mini App/g, '互动计数器')
  }
  if (key === 'counter' && action === 'dark') {
    return injectBeforeBodyEnd(
      next,
      'mock-counter-dark',
      '<style>body{background:#12141c!important}.card{background:#1c2030!important;color:#f2f2f2!important;border-color:#333!important}</style><!-- mock-counter-dark -->',
    )
  }
  if (key === 'counter' && action === 'compact') {
    return injectBeforeBodyEnd(
      next,
      'mock-counter-compact',
      '<style>.card{padding:14px!important}.count{font-size:36px!important;margin-bottom:8px!important}</style><!-- mock-counter-compact -->',
    )
  }

  return null
}

export function applyMockIterate(
  html: string,
  instruction: string,
  templateId?: string,
  actionId?: string,
): { ok: true; html: string; noteId: string } | { ok: false; reasonKey: 'unsupported' } {
  const key = iterateTemplateKey(templateId)
  const action = actionId && ACTIONS[key].includes(actionId) ? actionId : matchAction(key, instruction)
  if (!action) return { ok: false, reasonKey: 'unsupported' }
  const before = normalizeHtml(html)
  const noteId = `${key}.${action}`
  if (alreadyApplied(before, noteId)) {
    return { ok: true, html: before, noteId }
  }
  const next = applyAction(before, key, action)
  if (next == null || next === before) return { ok: false, reasonKey: 'unsupported' }
  return { ok: true, html: next, noteId }
}

function matchAction(templateId: string, instruction: string) {
  const text = instruction.trim().toLowerCase()
  const rules: Record<string, Array<[string, RegExp]>> = {
    snake: [
      ['slower', /慢|slower|slow/],
      ['faster', /快|faster|fast/],
      ['bigger', /大|棋盘|bigger|board/],
      ['green', /绿|green/],
    ],
    ledger: [
      ['usd', /美元|usd|\$|dollar/],
      ['sample', /示例|sample|午餐/],
      ['bigsum', /汇总|大号|summary/],
      ['dark', /深色|dark/],
    ],
    'trade-shop': [
      ['whatsapp', /whatsapp|微信/],
      ['moq', /起订|moq/],
      ['extra', /sku|产品|product/],
      ['light', /浅色|light/],
    ],
    ppt: [
      ['qa', /问答|q&a|qa/],
      ['bigtitle', /标题|title/],
      ['light', /浅色|light/],
      ['thanks', /谢谢|thanks/],
    ],
    mortgage: [
      ['years20', /20|年限|years/],
      ['total', /总额|total/],
      ['rate', /利率|2\.6|rate/],
      ['dark', /深色|dark/],
    ],
    profile: [
      ['skill', /技能|python|skill/],
      ['bigger', /名字|更大|bigger|name/],
      ['dark', /深色|dark/],
      ['mail', /邮箱|mail/],
    ],
    counter: [
      ['step5', /步进|\+5|step/],
      ['title', /标题|title/],
      ['dark', /深色|dark/],
      ['compact', /紧凑|compact/],
    ],
  }
  const hit = (rules[templateId] || []).find(([, re]) => re.test(text))
  return hit ? hit[0] : null
}

export const ITERATE_ACTIONS = ACTIONS
